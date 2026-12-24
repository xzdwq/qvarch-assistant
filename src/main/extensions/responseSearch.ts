import { randomUUID } from 'node:crypto'
import { isTextual, resType, type HookHit, type HookResType, type HookStatus } from '../../shared/hooks'
import { extensionsFor, type BrowserExtension } from '../../shared/extensions/model'
import { ProcessSupervisor, type RunControl } from '../process/processSupervisor'
import type { ExtensionStore } from './extensionStore'

/**
 * The extensions' search in their sites' answers: the answers of the chosen types (as they come) looked into by a
 * process of its own (one per answer, under the ProcessSupervisor), one at a time — the queue, the current one,
 * «Пропустить», «Стоп». What is found is kept with the extension.
 */
const MAX_HITS = 500
const MAX_QUEUE_BYTES = 300 * 1024 * 1024
/** One answer longer than this is given up (a catastrophic regular expression). */
const ITEM_SEC = 30
/** «Пропустить»: how long the process may take to stop between pieces before it is killed. */
const SKIP_GRACE_MS = 1000

type Match = { line: number; col: number; snippet: string; mAt: number; mLen: number }
/** What the search's process says (runner/hookWorker.ts). */
type WorkerMsg = { type: 'progress'; id: string; done?: number } | { type: 'done'; id: string; hits?: Match[]; skipped?: boolean; error?: string }
/** How one answer's search ended: its matches; skipped — stopped before the end (why — `error`). */
type SearchOutcome = { ok: boolean; hits: Match[]; skipped: boolean; error?: string }
const searchFailed = (error: string): SearchOutcome => ({ ok: false, hits: [], skipped: true, error })

interface Item {
  id: string
  extId: string
  url: string
  method: string
  type: HookResType
  status?: number
  size: number
  body: string
}
/** An answer as it is known before its body: its address, the protocol's resource type, its MIME type. */
type AnswerHead = { url: string; cdpType?: string; mime?: string }
/** The answer being looked into, and how far. */
type Current = Item & { done: number }
/** Where the search's news go. */
export interface SearchNews {
  hits(extId: string, hits: HookHit[]): void
  status(s: HookStatus): void
}

export class ResponseSearch {
  private queue: Item[] = []
  private queuedBytes = 0
  private cur?: Current
  private readonly searches: ProcessSupervisor<SearchOutcome>
  private st = { paused: false, scanned: 0, skipped: 0, hits: 0, note: undefined as string | undefined }
  private statusTimer?: NodeJS.Timeout

  constructor(
    workerPath: string,
    private readonly store: ExtensionStore,
    private readonly news: SearchNews,
  ) {
    this.searches = new ProcessSupervisor<SearchOutcome>({
      script: () => workerPath,
      serviceName: 'Qvarch Hooks',
      memoryMb: 1024,
      failure: (error) => searchFailed(error),
      stop: { kind: 'ask', message: { type: 'skip' }, graceMs: SKIP_GRACE_MS },
      restart: 'kill',
    })
  }

  /** Some extension of this page looks into its answers. */
  searching(url: string): boolean {
    return !this.st.paused && extensionsFor(this.store.list(), url).some((x) => x.search.on && !!x.search.query && x.search.types.length > 0)
  }
  /** What one found forgotten. */
  clearHits(extId: string): void {
    this.store.setHits(extId, [])
    this.news.hits(extId, [])
  }
  /** An extension gone: its answers waiting are dropped. */
  forget(extId: string): void {
    this.queue = this.queue.filter((q) => {
      if (q.extId === extId) this.queuedBytes -= q.size
      return q.extId !== extId
    })
    this.status()
  }

  /** The searching extensions of the page an answer fits: its kind, its address. */
  private wantedBy(pageUrl: string, r: AnswerHead): BrowserExtension[] {
    const type = resType(r.cdpType, r.mime)
    if (this.st.paused || !isTextual(r.mime ?? '', type)) return []
    return extensionsFor(this.store.list(), pageUrl).filter(({ search: s }) => s.on && !!s.query && s.types.includes(type) && (!s.urlHas || r.url.includes(s.urlHas)))
  }
  /** Some extension looks into such an answer: its body is worth taking from the page (a video, a font — never). */
  wants(pageUrl: string, r: AnswerHead): boolean {
    return this.wantedBy(pageUrl, r).length > 0
  }
  /** An answer came (its body taken already): queued for every searching extension of the page whose types it fits. */
  offer(pageUrl: string, r: AnswerHead & { method: string; status?: number; body: string; base64: boolean }): void {
    if (this.st.paused || r.base64) return
    const type = resType(r.cdpType, r.mime)
    for (const x of this.wantedBy(pageUrl, r)) {
      const s = x.search
      const size = r.body.length
      if (size > s.maxMb * 1024 * 1024) {
        this.st.skipped++
        this.st.note = `Пропущен (больше ${s.maxMb} МБ): ${r.url}`
        continue
      }
      if (this.queuedBytes + size > MAX_QUEUE_BYTES) {
        this.st.skipped++
        this.st.note = 'Очередь переполнена — ответы пропускаются, пока она не разберётся'
        continue
      }
      this.queue.push({ id: randomUUID(), extId: x.id, url: r.url, method: r.method, type, status: r.status, size, body: r.body })
      this.queuedBytes += size
    }
    this.status()
    this.next()
  }
  /** A message of the search's process: its progress, its answer (`done` ends the run). */
  private onWorker(itemId: string, raw: unknown, run: RunControl<SearchOutcome>): void {
    const m = raw as WorkerMsg | undefined
    const c = this.cur
    if (!c || c.id !== itemId || m?.id !== itemId) return
    switch (m.type) {
      case 'progress':
        c.done = m.done ?? c.done
        return this.status()
      case 'done':
        // (skipped on request: not ok — the supervisor gives it the stop's reason; the matches so far are kept)
        return run.finish({ ok: !m.skipped && !m.error, hits: m.hits ?? [], skipped: !!m.skipped, ...(m.error ? { error: m.error } : {}) })
    }
  }
  private next(): void {
    if (this.cur || this.st.paused) return
    const it = this.queue.shift()
    if (!it) return this.status()
    this.queuedBytes -= it.size
    const x = this.store.get(it.extId)
    if (!x) return this.next()
    const c: Current = { ...it, done: 0 }
    this.cur = c
    const job = { type: 'search', id: it.id, body: it.body, search: x.search, maxHits: 200 }
    void this.searches
      .start(it.id, { job, timeoutSec: ITEM_SEC, timeoutError: `дольше ${ITEM_SEC} с — выражение слишком сложное или ответ огромный`, onMessage: (m, run) => this.onWorker(it.id, m, run), exitError: () => 'процесс поиска завершился' })
      .then((r) => this.finish(c, r))
    // the body now lives in the process (sent as the run started): not kept here too
    job.body = ''
    c.body = ''
    this.status()
  }
  private finish(c: Current, r: SearchOutcome): void {
    if (this.cur !== c) return
    this.cur = undefined
    // (stopped / timed out / its process gone: skipped, with why; a bad expression: looked at, with the error)
    const { hits: found, skipped, error } = r
    if (skipped) {
      this.st.skipped++
      this.st.note = `Пропущен${error ? ` (${error})` : ''}: ${c.url}`
    } else this.st.scanned++
    if (error && !skipped) this.st.note = error
    if (found.length && this.store.get(c.extId)) this.keep(c, found)
    this.status()
    this.next()
  }
  /** The matches of one answer kept (the ones known already — once). */
  private keep(c: Current, found: Match[]): void {
    const list = this.store.hits(c.extId)
    const seen = new Set(list.map((x) => `${x.url}|${x.line}|${x.col}`))
    const fresh: HookHit[] = []
    for (const f of found) {
      const k = `${c.url}|${f.line}|${f.col}`
      if (seen.has(k)) continue
      seen.add(k)
      fresh.push({ id: randomUUID(), hookId: c.extId, at: Date.now(), url: c.url, method: c.method, type: c.type, status: c.status, ...f })
    }
    if (!fresh.length) return
    const all = [...fresh, ...list].slice(0, MAX_HITS)
    this.store.setHits(c.extId, all)
    this.st.hits += fresh.length
    this.news.hits(c.extId, all)
  }
  /** The one being looked into ended now: its process killed, the answer skipped (`why`). */
  private drop(why: string): void {
    const c = this.cur
    if (c) this.searches.finish(c.id, searchFailed(why))
  }
  /**
   * «Пропустить»: the one being looked into is left — the process asked (it stops between pieces, with what it
   * found); no answer at once (a long regular expression is one step) — killed, the next one gets a new process.
   */
  skip(): void {
    const c = this.cur
    if (c) this.searches.stop(c.id, 'пропущен')
  }
  /** «Стоп»: the queue dropped, the current one too; nothing is taken until «Продолжить». */
  pause(on: boolean): void {
    this.st.paused = on
    if (on) {
      this.queue = []
      this.queuedBytes = 0
      this.drop('остановлено')
    } else this.next()
    this.status()
  }
  getStatus(): HookStatus {
    const c = this.cur
    return {
      paused: this.st.paused,
      ...(c ? { current: { hookId: c.extId, url: c.url, type: c.type, size: c.size, done: c.done } } : {}),
      queued: this.queue.length,
      scanned: this.st.scanned,
      skipped: this.st.skipped,
      hits: this.st.hits,
      note: this.st.note,
    }
  }
  /** The status out — at most every 150 ms. */
  private status(): void {
    if (this.statusTimer) return
    this.statusTimer = setTimeout(() => {
      this.statusTimer = undefined
      this.news.status(this.getStatus())
    }, 150)
  }
  stop(): void {
    this.queue = []
    this.queuedBytes = 0
    this.st.paused = true
    this.drop('выход')
  }
}
