import { safeStorage } from 'electron'
import { ProcessSupervisor } from '../process/processSupervisor'
import { statSync } from 'node:fs'
import { readJsonFile, writeJsonAtomic } from '../fsAtomic'
import { join } from 'node:path'
import { DB_DEFAULTS, connName, sqlTemplates, type DbConn, type DbSchema, type ErSchema, type SqlMode, type SqlRun, type SqlRunOut, type SqlTemplate } from '../../shared/sql'
import type { Vault } from '../vault'
import { shortId } from '../../shared/id'

/**
 * «Базы данных»: the connections (data/databases.json; a password encrypted by Windows, never in a note, never back
 * to the page) and the queries run against them — each in a process of its own, watched: past its time, or stopped,
 * the process is asked to cancel the query on the server and close its connection, then killed.
 */
type Stored = Omit<DbConn, 'password' | 'hasPassword'> & { enc?: string; plain?: string }
/** Queries at once against one connection, at most (a note's «Выполнить всё» and a click — not a flood). */
const PER_CONN = 3
/** How long a structure read from a database is kept. */
const STRUCTURE_KEPT_MS = 5 * 60_000
/** A connection's structure as read: for completion, for an ER diagram; the reading for completion going on. */
interface Structure {
  schema?: DbSchema
  er?: ErSchema
  reading?: Promise<DbSchema | { error: string }>
}

export class SqlStore {
  private file: string
  /**
   * The queries going on, each in a process of its own: stopped — asked to cancel the query on the server and close
   * its connection (it answers — ended); if it does not in 10 s, killed (its socket goes with it).
   */
  private readonly queries: ProcessSupervisor<SqlRunOut>
  /** The connection of each query going on (queries at once per connection are limited). */
  private readonly runConn = new Map<string, string>()
  constructor(
    root: string,
    worker: string,
    private vault: Vault,
  ) {
    this.file = join(root, 'databases.json')
    this.queries = new ProcessSupervisor<SqlRunOut>({
      script: () => worker,
      serviceName: 'Qvarch SQL',
      memoryMb: 512,
      failure: (error, ms) => ({ ok: false, error, ms }),
      stop: { kind: 'ask', message: { type: 'stop' }, graceMs: 10_000 },
      restart: 'stop',
    })
  }

  private read(): Stored[] {
    // (a broken file is set aside: the connections in it are not overwritten by the next save)
    const d = readJsonFile<{ conns?: Stored[] }>(this.file)
    return Array.isArray(d?.conns) ? d.conns : []
  }
  private write(list: Stored[]): void {
    writeJsonAtomic(this.file, { v: 1, conns: list }, 2)
  }
  private password(s: Stored): string | undefined {
    if (s.enc)
      try {
        return safeStorage.decryptString(Buffer.from(s.enc, 'base64'))
      } catch {
        return undefined
      }
    return s.plain
  }
  /** The connections as the page sees them: no password, only whether there is one. */
  conns(): DbConn[] {
    return this.read().map(({ enc, plain, ...c }) => ({ ...c, hasPassword: !!(enc || plain) }))
  }
  /** Saved (a password given — encrypted; none given — the old one kept; '' — taken away). */
  save(c: DbConn): DbConn[] {
    const name = String(c.name ?? '').trim()
    if (!connName(name)) throw new Error('Имя подключения: буквы, цифры, «_», «-», «.» — без пробелов (так его пишут в заметке: db=имя)')
    const list = this.read()
    if (list.some((x) => x.name === name && x.id !== c.id)) throw new Error(`Подключение «${name}» уже есть`)
    const old = list.find((x) => x.id === c.id)
    const { password, hasPassword: _h, ...rest } = c
    const next: Stored = { ...rest, name, id: c.id || shortId() }
    if (password === undefined) {
      if (old?.enc) next.enc = old.enc
      if (old?.plain) next.plain = old.plain
    } else if (password) {
      if (safeStorage.isEncryptionAvailable()) next.enc = safeStorage.encryptString(password).toString('base64')
      else next.plain = password
    }
    this.write(old ? list.map((x) => (x.id === old.id ? next : x)) : [...list, next])
    // (it may be another database now)
    this.structures.delete(next.id)
    return this.conns()
  }
  remove(id: string): DbConn[] {
    this.write(this.read().filter((x) => x.id !== id))
    this.structures.delete(id)
    return this.conns()
  }

  /** A query run (or explained) on a connection by its name; `runId` — to stop it. */
  run(runId: string, connRef: string, sql: string, values: unknown[], mode: SqlMode): Promise<SqlRunOut> {
    return this.exec(runId, connRef, sql, values, mode, 'query')
  }
  /**
   * What was read of each connection's structure. A connection saved again gets a new record: what is still being read
   * by the old settings goes into the old one, never shown for the new database.
   */
  private readonly structures = new Map<string, Structure>()
  private structureOf(id: string): Structure {
    const had = this.structures.get(id)
    if (had) return had
    const made: Structure = {}
    this.structures.set(id, made)
    return made
  }
  /**
   * The connection's tables and columns, kept 5 minutes (a query's typing asks often); asked by several blocks at
   * once — read once.
   */
  async schema(connRef: string, fresh = false): Promise<DbSchema | { error: string }> {
    const s = this.read().find((x) => x.name === connRef || x.id === connRef)
    if (!s) return { error: `Нет подключения «${connRef}»` }
    const known = this.structureOf(s.id)
    if (known.schema && !fresh && Date.now() - known.schema.at < STRUCTURE_KEPT_MS) return known.schema
    known.reading ??= this.readSchema(s.id, known).finally(() => (known.reading = undefined))
    return known.reading
  }
  private async readSchema(connId: string, into: Structure): Promise<DbSchema | { error: string }> {
    const out = await this.exec(`schema#${connId}#${shortId()}`, connId, '', [], 'run', 'schema')
    const sc = (out.run as { schema?: DbSchema } | undefined)?.schema
    if (!out.ok || !sc) return { error: out.error ?? 'Схему не прочитать' }
    into.schema = sc
    return sc
  }
  /**
   * The connection's structure for an ER diagram (tables, columns, keys, references) — read only when asked (a button),
   * in a process of its own like any query (`runId` — to stop it: cancelled on the server); kept 5 minutes.
   */
  async er(runId: string, connRef: string, fresh = false): Promise<ErSchema | { error: string }> {
    const s = this.read().find((x) => x.name === connRef || x.id === connRef)
    if (!s) return { error: `Нет подключения «${connRef}»` }
    const known = this.structureOf(s.id)
    if (known.er && !fresh && Date.now() - known.er.at < STRUCTURE_KEPT_MS) return known.er
    const out = await this.exec(runId, s.id, '', [], 'run', 'er')
    const er = (out.run as { er?: ErSchema } | undefined)?.er
    if (!out.ok || !er) return { error: out.error ?? 'Структуру базы не прочитать' }
    known.er = er
    return er
  }
  /** What a process is started for: a query, the completion's schema, the ER diagram's structure. */
  private exec(runId: string, connRef: string, sql: string, values: unknown[], mode: SqlMode, what: 'query' | 'schema' | 'er'): Promise<SqlRunOut> {
    const s = this.read().find((x) => x.name === connRef || x.id === connRef)
    if (!s) return Promise.resolve({ ok: false, error: connRef ? `Нет подключения «${connRef}» — добавьте его в «Базы данных»` : 'Не выбрано подключение', ms: 0 })
    if (this.queries.count((id) => id !== runId && this.runConn.get(id) === s.id) >= PER_CONN) return Promise.resolve({ ok: false, error: `К «${s.name}» уже идут ${PER_CONN} запроса — дождитесь их или остановите`, ms: 0 })
    const { enc: _e, plain: _p, ...base } = s
    const conn: DbConn = { ...base, password: this.password(s) }
    const sec = (conn.timeoutSec ?? DB_DEFAULTS.timeoutSec) + DB_DEFAULTS.connectSec + 15
    const t0 = Date.now()
    this.runConn.set(runId, s.id)
    const done = this.queries.start(runId, {
      job: { conn, sql, values, mode, schema: what === 'schema', er: what === 'er' },
      timeoutSec: sec,
      // the server's own limit failed to stop it, the process did not answer: stopped from here
      timeoutError: `Нет ответа дольше ${sec} с — запрос снят, соединение закрыто`,
      onMessage: (raw, run) => {
        const m = raw as { ok: boolean; run?: SqlRun; error?: string }
        run.finish({ ok: !!m.ok, run: m.run, error: m.error, ms: Date.now() - t0 })
      },
      exitError: (code) => (code ? `Процесс запроса завершился (код ${code})` : 'Процесс запроса завершился'),
    })
    void done.finally(() => {
      if (!this.queries.has(runId)) this.runConn.delete(runId)
    })
    return done
  }
  /**
   * Stopped: the process asked to cancel the query on the server and close its connection (it answers — ended); if it
   * does not in 10 s, killed (its socket goes with it; the server's own limits end the rest).
   */
  stop(runId: string, reason = 'Запрос остановлен — на сервере снят, соединение закрыто'): void {
    this.queries.stop(runId, reason)
  }
  /** Every query stopped (the app closing). */
  stopAll(): void {
    this.queries.stopAll('Приложение закрывается')
  }

  // ---------- the library: every query of the notebook ----------
  private cache = new Map<string, { mtime: number; list: SqlTemplate[] }>()
  /** The notebook's queries (each note read again only when it changed). */
  library(): SqlTemplate[] {
    const out: SqlTemplate[] = []
    const seen = new Set<string>()
    const walk = (nodes: ReturnType<Vault['tree']>) => {
      for (const n of nodes) {
        if (n.dir) {
          walk(n.children ?? [])
          continue
        }
        if (!/\.md$/i.test(n.path)) continue
        seen.add(n.path)
        let mtime = n.mtime
        try {
          mtime = statSync(join(this.vault.root, n.path)).mtimeMs
        } catch {
          // (gone meanwhile)
        }
        const c = this.cache.get(n.path)
        if (c && c.mtime === mtime) {
          out.push(...c.list)
          continue
        }
        let text = ''
        try {
          text = this.vault.read(n.path)
        } catch {
          continue
        }
        const list = /^(?:`{3,}|~{3,})\s*sql(?![\w-])/im.test(text) ? sqlTemplates(n.path, text) : []
        this.cache.set(n.path, { mtime, list })
        out.push(...list)
      }
    }
    walk(this.vault.tree())
    for (const k of [...this.cache.keys()]) if (!seen.has(k)) this.cache.delete(k)
    return out
  }
}
