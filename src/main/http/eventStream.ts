import { feedText, SseParser, type FeedHead, type HttpFeed, type SseEvent } from '../../shared/httpFeed'
import { reasonOf } from './answerText'
import { Gathering, type ListenLimits, type RunFeed } from './runFeed'

/** What is kept of a stream as it came, byte for byte (the messages have limits of their own). */
const RAW_LIMIT = 5 * 1024 * 1024

/**
 * An answer of the type `text/event-stream` read as it comes: till the server closes it, the person stops it, a limit.
 * A connection broken on the way is the feed's end, not the run's failure: what came before is there.
 */
export async function readEventStream(body: ReadableStream<Uint8Array>, head: Omit<FeedHead, 'kind' | 'at'>, feed: RunFeed, limits: ListenLimits, cut: AbortSignal): Promise<{ bytes: Buffer; size: number; feed: HttpFeed }> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  const parser = new SseParser()
  const gathering = new Gathering({ ...head, kind: 'sse', at: Date.now() }, feed, limits, () => void reader.cancel().catch(() => undefined))
  gathering.start()
  const chunks: Buffer[] = []
  let kept = 0
  let size = 0
  const take = (events: SseEvent[]) => {
    for (const e of events) gathering.add({ at: Date.now(), dir: 'in', ...(e.event ? { event: e.event } : {}), ...(e.id ? { id: e.id } : {}), ...feedText(e.data), size: Buffer.byteLength(e.data) })
  }
  try {
    while (!gathering.over) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (kept < RAW_LIMIT) {
        const piece = Buffer.from(value).subarray(0, RAW_LIMIT - kept)
        chunks.push(piece)
        kept += piece.length
      }
      take(parser.push(decoder.decode(value, { stream: true })))
    }
    if (!gathering.over) {
      take(parser.push(decoder.decode()))
      take(parser.end())
    }
  } catch (e) {
    gathering.end('error', reasonOf(e))
    if (cut.aborted) {
      gathering.close()
      throw e
    }
  }
  return { bytes: Buffer.concat(chunks), size, feed: gathering.close() }
}
