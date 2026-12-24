import { CHAT_PAGE, mergeMessages, type ChatMessage, type ChatRoom } from '../transport/chat'
import { isWaitingSeq } from '../transport/chatOffline'
import { agentsCalled, type Caller } from './trigger'

/**
 * The calls that came to one's agents while the app was away. Each room has a mark — the last message the agents looked
 * at with nothing left out before it; what came after the mark is read from the server and answered once.
 */

/**
 * The mark after a message came: moved on only when nothing is left out between them (a message that came first after a
 * break leaves the mark before the break — what was missed is still to be read). A waiting message has no number yet.
 */
export function nextHandled(handled: number | undefined, seq: number): number | undefined {
  if (isWaitingSeq(seq)) return handled
  if (handled === undefined) return seq
  return seq === handled + 1 ? seq : handled
}

/**
 * A room's messages after `from`, page by page back from the latest: to the message after `from`, or to ones older than
 * `notBefore` (too late to answer), or to the room's beginning. A page that fails — the whole reading fails.
 */
export async function fetchSince(page: (before?: number) => Promise<ChatMessage[]>, from: number, notBefore: number, size = CHAT_PAGE): Promise<ChatMessage[]> {
  let list: ChatMessage[] = []
  for (;;) {
    const before = list[0]?.seq
    const got = await page(before)
    list = mergeMessages(got, list)
    const oldest = list[0]
    if (!oldest || got.length < size || oldest.seq <= from + 1 || oldest.at < notBefore || oldest.seq === before) return list
  }
}

export interface MissedCall {
  message: ChatMessage
  caller: Caller
}
/**
 * The calls to answer now among a room's messages: each agent answers once — its latest call after the mark (all the
 * talk since is in its context). Not the ones looked at already (`seen`), older than `notBefore`, or answered (by a
 * message in `talk` — sent or waiting to go).
 */
export function missedCalls(list: readonly ChatMessage[], o: { room: Pick<ChatRoom, 'agents'>; me: string; from: number; notBefore: number; seen: (m: ChatMessage) => boolean; talk: readonly ChatMessage[] }): Map<string, MissedCall> {
  const out = new Map<string, MissedCall>()
  const answered = new Set(o.talk.flatMap((m) => (m.agent && m.reply ? [`${m.agent.id}\n${m.reply.seq}`] : [])))
  for (const m of list) {
    if (m.seq <= o.from || o.seen(m) || m.at < o.notBefore) continue
    for (const c of agentsCalled(m, o.room, o.me)) {
      // (its answer was given with the calls before it in sight: they are answered too)
      if (answered.has(`${c.agent}\n${m.seq}`)) out.delete(c.agent)
      else out.set(c.agent, { message: m, caller: c.caller })
    }
  }
  return out
}
