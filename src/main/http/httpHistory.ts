import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { safeStorage } from 'electron'
import type { HttpResponse } from '../../shared/http'
import { HISTORY_LIMITS, historyExtra, type HistoryFile, type HttpHistoryItem } from '../../shared/httpAnswer'
import { shortId } from '../../shared/id'

/** A run as it is kept: what the list shows, the answer without its body. */
interface Entry {
  item: HttpHistoryItem
  answer?: Omit<HttpResponse, 'body'>
  /** Only the beginning of the body is kept. */
  cut?: boolean
}
/** The latest answers' bytes stay in memory (to be saved whole whatever the history keeps). */
const MEMORY_BYTES = 64 * 1024 * 1024
/** The limits of all requests together are looked at once in so many runs. */
const SWEEP_EACH = 25
const IV = 12
const TAG = 16
/** An id that is a file's name and nothing more. */
const SAFE = /^[\w-]+$/

/**
 * The answers' bytes and the runs kept: `data/http-history/<request>/<time>-<id>.bin`, each encrypted by a key that
 * Windows keeps (DPAPI). No encryption here — nothing is written. A failure to keep a run never fails the run.
 */
export class HttpHistory {
  private memory = new Map<string, Buffer>()
  private key?: Buffer
  private runs = 0
  constructor(private dir: string) {}

  /** An answer's bytes held; the id they are asked by. */
  hold(bytes: Buffer): string {
    const id = `${Date.now()}-${shortId()}`
    this.memory.set(id, bytes)
    let total = 0
    for (const b of this.memory.values()) total += b.length
    // (the one just come stays, however big)
    for (const [old, b] of this.memory) {
      if (total <= MEMORY_BYTES || old === id) break
      this.memory.delete(old)
      total -= b.length
    }
    return id
  }

  add(request: string, run: Omit<HttpHistoryItem, 'id' | 'at'>, answer?: HttpResponse): void {
    if (!SAFE.test(request)) return
    try {
      const key = this.openKey()
      if (!key) return
      const id = answer?.raw ?? `${Date.now()}-${shortId()}`
      const bytes = this.memory.get(id) ?? Buffer.alloc(0)
      const { body: _body, ...rest } = answer ?? { body: '' }
      const cut = bytes.length > HISTORY_LIMITS.answerBytes
      const entry: Entry = { item: { ...run, id, at: Number(id.split('-')[0]) }, ...(answer ? { answer: rest as Omit<HttpResponse, 'body'> } : {}), ...(cut ? { cut } : {}) }
      const meta = Buffer.from(JSON.stringify(entry))
      const length = Buffer.alloc(4)
      length.writeUInt32BE(meta.length)
      const folder = join(this.dir, request)
      mkdirSync(folder, { recursive: true })
      writeFileSync(join(folder, `${id}.bin`), seal(key, Buffer.concat([length, meta, bytes.subarray(0, HISTORY_LIMITS.answerBytes)])))
      for (const f of this.filesOf(request).slice(HISTORY_LIMITS.perRequest)) rmSync(f.path, { force: true })
      if (this.runs++ % SWEEP_EACH === 0) this.sweep()
    } catch (e) {
      console.error('[http history]', e)
    }
  }

  /** A request's kept runs, the latest first (one that cannot be read — skipped). */
  list(request: string): HttpHistoryItem[] {
    return this.filesOf(request).flatMap((f) => this.read(f.path)?.entry.item ?? [])
  }
  /** A kept run: its answer and the bytes of it that are kept. */
  open(request: string, id: string): { item: HttpHistoryItem; answer?: Omit<HttpResponse, 'body'>; bytes: Buffer } | undefined {
    const got = this.read(this.file(request, id))
    return got && { item: got.entry.item, answer: got.entry.answer, bytes: got.bytes }
  }
  /** An answer's bytes, all of them. */
  bytes(request: string, id: string): Buffer {
    const held = this.memory.get(id)
    if (held) return held
    const got = this.read(this.file(request, id))
    if (!got) throw new Error('Байты этого ответа уже не хранятся — отправьте запрос ещё раз')
    if (got.entry.cut) throw new Error(`В истории хранится только начало большого ответа (${HISTORY_LIMITS.answerBytes / 1024 / 1024} МБ) — отправьте запрос ещё раз и сохраните сразу`)
    return got.bytes
  }
  /** The kept runs of a request forgotten, or all of them (with the key). */
  clear(request?: string): void {
    if (request !== undefined && !SAFE.test(request)) return
    rmSync(request === undefined ? this.dir : join(this.dir, request), { recursive: true, force: true })
    if (request === undefined) this.key = undefined
  }

  private file(request: string, id: string): string {
    if (!SAFE.test(request) || !SAFE.test(id)) throw new Error('История: неверный адрес записи')
    return join(this.dir, request, `${id}.bin`)
  }
  private filesOf(request: string): HistoryFile[] {
    const folder = join(this.dir, request)
    if (!SAFE.test(request) || !existsSync(folder)) return []
    return readdirSync(folder)
      .filter((f) => f.endsWith('.bin'))
      .map((f) => ({ path: join(folder, f), at: Number(f.split('-')[0]) || 0, size: 0 }))
      .sort((a, b) => b.at - a.at)
  }
  private sweep(): void {
    const all = readdirSync(this.dir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .flatMap((d) => this.filesOf(d.name))
      .map((f) => ({ ...f, size: statSync(f.path).size }))
    for (const f of historyExtra(all, Date.now())) rmSync(f.path, { force: true })
  }

  private read(path: string): { entry: Entry; bytes: Buffer } | undefined {
    try {
      const key = existsSync(path) ? this.openKey() : undefined
      if (!key) return undefined
      const plain = unseal(key, readFileSync(path))
      const end = 4 + plain.readUInt32BE(0)
      return { entry: JSON.parse(plain.toString('utf8', 4, end)) as Entry, bytes: plain.subarray(end) }
    } catch {
      return undefined
    }
  }
  /** The history's key, made at the first run kept; one that cannot be opened is left alone (nothing is kept then). */
  private openKey(): Buffer | undefined {
    if (this.key) return this.key
    if (!safeStorage.isEncryptionAvailable()) return undefined
    const file = join(this.dir, 'key')
    if (existsSync(file)) return (this.key = Buffer.from(safeStorage.decryptString(readFileSync(file)), 'base64'))
    const made = randomBytes(32)
    mkdirSync(this.dir, { recursive: true })
    writeFileSync(file, safeStorage.encryptString(made.toString('base64')))
    return (this.key = made)
  }
}

function seal(key: Buffer, plain: Buffer): Buffer {
  const iv = randomBytes(IV)
  const c = createCipheriv('aes-256-gcm', key, iv)
  const text = Buffer.concat([c.update(plain), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), text])
}
function unseal(key: Buffer, sealed: Buffer): Buffer {
  const d = createDecipheriv('aes-256-gcm', key, sealed.subarray(0, IV))
  d.setAuthTag(sealed.subarray(IV, IV + TAG))
  return Buffer.concat([d.update(sealed.subarray(IV + TAG)), d.final()])
}
