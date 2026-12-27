import { FEED_LIMITS, FeedKeeper, type FeedEnd, type FeedHead, type FeedKind, type FeedMessage, type FeedNews, type HttpFeed, type NewFeedMessage } from '../../shared/httpFeed'
import { streamLimitOf, UNWATCHED_SOCKET_SEC, type HttpOptions } from '../../shared/httpOptions'

/** An open connection as its run holds it: ended with what has come, written to (a socket). */
interface OpenLine {
  end: () => void
  send?: (text: string) => void
}
/** The window is told at most this often. */
const TELL_MS = 100

/** A run's streaming connection: told to the window that watches, ended softly, written to. */
export class RunFeed {
  private line?: OpenLine
  private waiting: FeedMessage[] = []
  private timer?: ReturnType<typeof setTimeout>
  /** `endless` — it goes on till it is stopped (someone is looking at it). */
  constructor(
    private readonly tell?: (news: FeedNews) => void,
    readonly endless = !!tell,
  ) {}

  open(head: FeedHead, line: OpenLine): void {
    this.line = line
    this.tell?.({ head, messages: [] })
  }
  add(m: FeedMessage): void {
    if (!this.tell) return
    this.waiting.push(m)
    // (more than is kept there anyway)
    if (this.waiting.length > FEED_LIMITS.messages) this.waiting.shift()
    this.timer ??= setTimeout(() => this.flush(), TELL_MS)
  }
  close(): void {
    this.line = undefined
    this.flush()
  }
  /** Ended with what has come; false — nothing is open (or it is ending already). */
  finish(): boolean {
    const line = this.line
    this.line = undefined
    line?.end()
    return !!line
  }
  send(text: string): void {
    if (!this.line?.send) throw new Error('Соединение уже закрыто')
    this.line.send(text)
  }
  private flush(): void {
    clearTimeout(this.timer)
    this.timer = undefined
    if (this.waiting.length) this.tell?.({ messages: this.waiting })
    this.waiting = []
  }
}

/** How long a stream is listened to, till how many messages came (none — with no end of its own). */
export interface ListenLimits {
  sec?: number
  max?: number
}
/** Set by the person; not set — endless when it is to be stopped by hand, else as long as an answer is waited for (a socket — less). */
export function listenLimits(kind: FeedKind, o: HttpOptions, answerSec: number, endless: boolean): ListenLimits {
  const unwatched: Record<FeedKind, number> = { sse: answerSec, ws: Math.min(answerSec, UNWATCHED_SOCKET_SEC) }
  return { sec: streamLimitOf('streamSec', o.streamSec) ?? (endless ? undefined : unwatched[kind]), max: streamLimitOf('streamMax', o.streamMax) }
}

/** A stream being gathered: its messages, its limits, why it ended (the first reason said holds). */
export class Gathering {
  private readonly keeper: FeedKeeper
  private timer?: ReturnType<typeof setTimeout>
  private why?: { ended: FeedEnd; note?: string }
  private came = 0
  /** `hangUp` — how the connection is closed when it ends on this side. */
  constructor(
    private readonly head: FeedHead,
    private readonly feed: RunFeed,
    private readonly limits: ListenLimits,
    private readonly hangUp: () => void,
  ) {
    this.keeper = new FeedKeeper(head.kind)
  }
  /** The connection is open: told to who watches, the time goes. `send` — how it is written to. */
  start(send?: (text: string) => void): void {
    const { sec } = this.limits
    if (sec) this.timer = setTimeout(() => this.end('limit', `${sec} с`), sec * 1000)
    this.feed.open(this.head, { end: () => this.end('stopped'), send })
  }
  get over(): boolean {
    return !!this.why
  }
  add(m: NewFeedMessage): void {
    if (this.why) return
    this.feed.add(this.keeper.add(m))
    if (m.dir === 'in' && ++this.came === this.limits.max) this.end('limit', `сообщений: ${this.came}`)
  }
  end(ended: FeedEnd, note?: string): void {
    if (this.why) return
    this.why = { ended, ...(note ? { note } : {}) }
    clearTimeout(this.timer)
    this.hangUp()
  }
  /** The connection is closed: all that was gathered. */
  close(): HttpFeed {
    clearTimeout(this.timer)
    this.feed.close()
    return this.keeper.feed(this.why ?? { ended: 'server' })
  }
}
