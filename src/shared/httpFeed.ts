/**
 * An answer that comes as messages while the connection is open: Server-Sent Events (an HTTP answer of the type
 * `text/event-stream`) and WebSocket (both ways). The messages, their limits, the reading of an event stream.
 */
export const FEED_KINDS = ['sse', 'ws'] as const
export type FeedKind = (typeof FEED_KINDS)[number]
export const FEED_LABEL: Record<FeedKind, string> = { sse: 'SSE', ws: 'WebSocket' }

/** Why a feed is over: the server closed it, the person did, its limit was reached, the connection broke. */
export const FEED_ENDS = ['server', 'stopped', 'limit', 'error'] as const
export type FeedEnd = (typeof FEED_ENDS)[number]
export const FEED_END_LABEL: Record<FeedEnd, string> = { server: 'сервер закрыл соединение', stopped: 'остановлено', limit: 'достигнут предел', error: 'соединение оборвалось' }

export interface FeedMessage {
  /** Its number from the beginning (1…): stays its own when the oldest are dropped. */
  n: number
  /** When, ms. */
  at: number
  dir: 'in' | 'out'
  /** SSE: the event's name (none — «message») and its id. */
  event?: string
  id?: string
  text: string
  /** Bytes, all of it. */
  size: number
  /** The text is the beginning of the bytes in hex. */
  binary?: boolean
  /** Only the beginning is kept. */
  cut?: boolean
}
export type NewFeedMessage = Omit<FeedMessage, 'n'>
export interface HttpFeed {
  kind: FeedKind
  messages: FeedMessage[]
  /** So many of the oldest are not kept. */
  dropped: number
  ended?: FeedEnd
  /** The end in detail: the closing code, the limit, what broke. */
  note?: string
}
/** What a feed's connection opened with. */
export interface FeedHead {
  kind: FeedKind
  status: number
  statusText: string
  headers: Array<[string, string]>
  url: string
  /** When, ms. */
  at: number
}
/** What the window that watches a run is told: the connection opened (once), the messages since the last time. */
export interface FeedNews {
  head?: FeedHead
  messages: FeedMessage[]
}
/** What is kept of a feed: the latest messages, their characters together, the characters of one. */
export const FEED_LIMITS = { messages: 1000, chars: 2_000_000, message: 256_000 } as const

/** A message's text within the limit of one. */
export const feedText = (text: string): Pick<FeedMessage, 'text' | 'cut'> => (text.length > FEED_LIMITS.message ? { text: text.slice(0, FEED_LIMITS.message), cut: true } : { text })

/** A feed's messages kept within the limits (in the main process and in the window that watches it). */
export class FeedKeeper {
  private readonly messages: FeedMessage[] = []
  private chars = 0
  private count = 0
  constructor(readonly kind: FeedKind) {}

  /** A message that has just come: numbered, kept. */
  add(m: NewFeedMessage): FeedMessage {
    const message: FeedMessage = { ...m, n: this.count + 1 }
    this.take(message)
    return message
  }
  /** One numbered already. */
  take(m: FeedMessage): void {
    this.count = m.n
    this.messages.push(m)
    this.chars += m.text.length
    while (this.messages.length > FEED_LIMITS.messages || (this.chars > FEED_LIMITS.chars && this.messages.length > 1)) this.chars -= this.messages.shift()!.text.length
  }
  /** The feed as it is now (its own list: goes on being its own). */
  feed(end?: { ended: FeedEnd; note?: string }): HttpFeed {
    return { kind: this.kind, messages: [...this.messages], dropped: this.count - this.messages.length, ...end }
  }
}

/** The messages that came, as an answer's body: one a line. */
export const feedBody = (feed: HttpFeed): string => feed.messages.filter((m) => m.dir === 'in').map((m) => m.text).join('\n')
/** A feed's end in words. */
export const feedEndText = (f: Pick<HttpFeed, 'ended' | 'note'>): string => (f.ended ? `${FEED_END_LABEL[f.ended]}${f.note ? `: ${f.note}` : ''}` : '')
export const isEventStream = (contentType: string | null | undefined): boolean => (contentType ?? '').split(';')[0].trim().toLowerCase() === 'text/event-stream'

export interface SseEvent {
  event?: string
  id?: string
  data: string
}
/**
 * An event stream read piece by piece (https://html.spec.whatwg.org/multipage/server-sent-events.html): lines end with
 * CR, LF or both, an event — with an empty line. `end` gives the one the stream broke off on: the person is shown it.
 */
export class SseParser {
  private rest = ''
  private first = true
  private data: string[] = []
  private event = ''
  private id = ''

  push(piece: string): SseEvent[] {
    let text = this.rest + piece
    if (this.first && text) {
      this.first = false
      if (text.startsWith('\uFEFF')) text = text.slice(1)
    }
    const out: SseEvent[] = []
    let from = 0
    for (;;) {
      const at = nextBreak(text, from)
      // (a CR at the very end may be half of a CRLF: the next piece tells)
      if (at < 0 || (text[at] === '\r' && at === text.length - 1)) break
      this.line(text.slice(from, at), out)
      from = at + (text[at] === '\r' && text[at + 1] === '\n' ? 2 : 1)
    }
    this.rest = text.slice(from)
    return out
  }
  /** The stream is over: the last event, if it was left without its empty line. */
  end(): SseEvent[] {
    const out: SseEvent[] = []
    if (this.rest) this.line(this.rest.replace(/\r$/, ''), out)
    this.rest = ''
    this.dispatch(out)
    return out
  }

  private line(line: string, out: SseEvent[]): void {
    if (!line) return this.dispatch(out)
    const colon = line.indexOf(':')
    // (a comment — a server's «still here»)
    if (colon === 0) return
    const field = colon < 0 ? line : line.slice(0, colon)
    const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '')
    switch (field) {
      case 'data':
        this.data.push(value)
        break
      case 'event':
        this.event = value
        break
      case 'id':
        if (!value.includes('\0')) this.id = value
        break
    }
  }
  private dispatch(out: SseEvent[]): void {
    // (the id holds on for the events after it; an event with no data is none)
    if (this.data.length) out.push({ ...(this.event ? { event: this.event } : {}), ...(this.id ? { id: this.id } : {}), data: this.data.join('\n') })
    this.data = []
    this.event = ''
  }
}
function nextBreak(text: string, from: number): number {
  const lf = text.indexOf('\n', from)
  const cr = text.indexOf('\r', from)
  return lf < 0 ? cr : cr < 0 ? lf : Math.min(lf, cr)
}
