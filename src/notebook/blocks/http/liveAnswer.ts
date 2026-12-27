import { shallowRef, toRaw, type ShallowRef } from 'vue'
import { FeedKeeper, type FeedHead, type FeedMessage, type FeedNews, type HttpFeed } from '../../../shared/httpFeed'
import { runApi } from '../../engine/runApi'
import type { RunEnv } from '../../engine/runEnv'
import { publishGathered } from '../../engine/runStore'
import type { BlockRun } from '../../engine/runTypes'
import { streamAnswer } from './httpText'

/**
 * A stream (SSE, WebSocket) of a request block while it goes on: its messages shown under the block, its value in the
 * note growing, every message that came — a change of the value (the blocks waiting for it run: `on=`).
 */

/** The value in the note is renewed this often at most (each message's own blocks see it at once). */
const SHOW_MS = 250
/** The open streams by the runs they are of (kept by no file: over — it is the run's answer). */
const feeds = new WeakMap<BlockRun, ShallowRef<HttpFeed | undefined>>()
/** A run that may stream, before it is recorded as going: who shows it follows its stream from the start. */
export function mayStream(run: BlockRun): BlockRun {
  feeds.set(run, shallowRef())
  return run
}
/** A run's open stream as it is now (followed by who shows it). */
export const liveFeedOf = (run: BlockRun | undefined): HttpFeed | undefined => (run ? feeds.get(toRaw(run))?.value : undefined)

const followers = new Map<string, (news: FeedNews) => void>()
let listening = false
function follow(runId: string, take: (news: FeedNews) => void): () => void {
  if (!listening) {
    listening = true
    runApi().onHttpFeed((id, news) => followers.get(id)?.(news))
  }
  followers.set(runId, take)
  return () => void followers.delete(runId)
}

export class LiveAnswer {
  private readonly shown: ShallowRef<HttpFeed | undefined>
  private head?: FeedHead
  private keeper?: FeedKeeper
  private last = 0
  private timer?: ReturnType<typeof setTimeout>
  private readonly leave: () => void
  /** `run` — the run as it is recorded going (mayStream); `name` — what the block publishes under. */
  constructor(
    runId: string,
    private readonly env: RunEnv,
    private readonly block: { key: string; name?: string },
    run: BlockRun,
    private readonly isLatest: () => boolean,
  ) {
    this.shown = feeds.get(run)!
    this.leave = follow(runId, (news) => this.take(news))
  }
  /** The run is over: the messages that did not come on the way (its answer has them all) are taken from it. */
  end(answer?: { status: number; statusText: string; headers: Array<[string, string]>; url: string; feed?: HttpFeed }): void {
    this.leave()
    if (answer?.feed) this.take({ ...(this.head ? {} : { head: { ...answer, kind: answer.feed.kind, at: Date.now() } }), messages: answer.feed.messages })
    clearTimeout(this.timer)
    const { name, key } = this.block
    // (cut off: what came is all there is)
    if (!answer?.feed && this.last && name && !this.env.id && this.isLatest()) publishGathered(this.env.notePath, name, this.valueAt(this.shown.value!), 'http', key, { partial: true })
  }

  private take({ head, messages }: FeedNews): void {
    if (!this.isLatest()) return
    if (head) {
      this.head = head
      this.keeper = new FeedKeeper(head.kind)
    }
    if (!this.keeper || !this.head) return
    const fresh = messages.filter((m) => m.n > this.last)
    for (const m of fresh) this.keeper.take(m)
    this.last = fresh.at(-1)?.n ?? this.last
    const feed = this.keeper.feed()
    this.shown.value = feed
    const { name, key } = this.block
    // (in a loop a pass gives its value once it is whole)
    if (!name || this.env.id || !fresh.length) return
    this.timer ??= setTimeout(() => this.show(), SHOW_MS)
    for (const m of fresh) if (m.dir === 'in') this.env.told({ name, block: key, each: true, value: () => this.valueAt(feed, m) })
  }
  /** The answer as it was when a message came: that message, the ones before it. */
  private valueAt(feed: HttpFeed, m?: FeedMessage): unknown {
    return streamAnswer(this.head!, m ? { ...feed, messages: feed.messages.filter((x) => x.n <= m.n) } : feed)
  }
  private show(): void {
    this.timer = undefined
    const { name, key } = this.block
    if (name && this.shown.value && this.isLatest()) publishGathered(this.env.notePath, name, this.valueAt(this.shown.value), 'http', key, { running: true })
  }
}
