import { pauseAfter, ReindexQueue, SLICE } from '../../notebook/domain/graph/reindexQueue'
import type { ThingHost, ThingSource } from './thingSource'
import type { ThingStore } from './thingStore'

/** All the sources are read through this long after the start (the app is busy then). */
const RECONCILE_DELAY_MS = 5000

/** A batch of a kind as the queue's key (a kind has no spaces). */
const keyOf = (kind: string, batch: string) => `${kind} ${batch}`
const splitKey = (key: string): [string, string] => [key.slice(0, key.indexOf(' ')), key.slice(key.indexOf(' ') + 1)]

/**
 * The app's things kept up to date in the background, as the notes are (VaultGraph): a change only marks its batch,
 * a settled one is read again, in slices. At the start every batch is read once — what changed while the app was
 * closed is caught up, what is gone is dropped. A source that fails keeps what it gave before; the others go on.
 */
export class ThingIndexer {
  private queue = new ReindexQueue()
  private backlog: string[] = []
  private timer?: NodeJS.Timeout
  private startTimer?: NodeJS.Timeout
  private closed = false
  private reconciled = false

  constructor(
    private store: () => ThingStore,
    private sources: Readonly<Record<string, ThingSource>>,
    private host: ThingHost,
  ) {}

  start(): void {
    for (const [kind, s] of Object.entries(this.sources)) s.watch(this.host, (batch) => this.changed(kind, batch))
    this.startTimer = setTimeout(() => this.reconcile(), RECONCILE_DELAY_MS)
  }
  /** The start's reading is not done yet. */
  get behind(): boolean {
    return !this.reconciled || this.backlog.length > 0
  }
  close(): void {
    this.closed = true
    clearTimeout(this.timer)
    clearTimeout(this.startTimer)
  }
  /** What changed is read now (a search is never behind it); the start's reading goes on in the background. */
  flush(): void {
    if (this.closed) return
    const recent = this.queue.takeAll()
    this.backlog = this.backlog.filter((k) => !recent.includes(k))
    for (const k of recent) this.index(k)
  }

  private changed(kind: string, batch: string): void {
    if (this.closed) return
    this.queue.mark(keyOf(kind, batch), Date.now())
    this.schedule()
  }
  private reconcile(): void {
    this.safely('start', () => {
      for (const kind of this.store().kinds()) if (!this.sources[kind]) this.dropGone(kind, [])
    })
    for (const [kind, s] of Object.entries(this.sources))
      this.safely(kind, () => {
        const batches = s.batches(this.host)
        this.dropGone(kind, batches)
        this.backlog.push(...batches.map((b) => keyOf(kind, b)))
      })
    this.reconciled = true
    this.schedule()
  }
  private dropGone(kind: string, there: readonly string[]): void {
    const now = new Set(there)
    for (const b of this.store().batchesOf(kind)) if (!now.has(b)) this.store().dropBatch(kind, b)
  }

  private schedule(delay?: number): void {
    if (this.closed) return
    clearTimeout(this.timer)
    const next = this.backlog.length ? 0 : this.queue.nextDue()
    if (next === undefined) return
    this.timer = setTimeout(() => this.slice(), delay ?? Math.max(0, next - Date.now()))
  }
  private slice(): void {
    const waiting = new Set(this.backlog)
    this.backlog.push(...this.queue.takeDue(Date.now()).filter((k) => !waiting.has(k)))
    const t0 = performance.now()
    while (this.backlog.length && performance.now() - t0 < SLICE.budgetMs) this.index(this.backlog.shift()!)
    this.schedule(this.backlog.length ? pauseAfter(performance.now() - t0) : undefined)
  }
  private index(key: string): void {
    const [kind, batch] = splitKey(key)
    this.safely(kind, () => this.store().putBatch(kind, batch, this.sources[kind].read(this.host, batch)))
  }
  /** The index is a help, never a hindrance: its failure leaves the app as it is. */
  private safely(what: string, fn: () => void): void {
    try {
      fn()
    } catch (e) {
      console.warn(`[things] ${what}:`, e instanceof Error ? e.message : e)
    }
  }
}
