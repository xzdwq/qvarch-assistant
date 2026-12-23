import type { ChatMessage, ChatRoom } from '../transport/chat'
import type { DeviceInfo } from '../transport/protocol'

/**
 * Which of this person's agents a message calls: the ones it mentions — by their owner always; by anyone else only
 * when its owner lets the room's others call it (`open`). An agent answering may call another agent; such a chain goes
 * this deep at most (no two agents calling each other forever). Never itself.
 */
export const CHAIN_MAX = 3

/** Who called an agent: its owner himself (all its tools) or anyone else (another person, an agent — fewer tools). */
export type Caller = 'owner' | 'other'

export interface Call {
  agent: string
  caller: Caller
}

export function agentsCalled(m: ChatMessage, room: Pick<ChatRoom, 'agents'>, me: string): Call[] {
  if (m.agent && (m.chain ?? 0) >= CHAIN_MAX) return []
  // (a person's own message: the device is theirs and no agent wrote it)
  const caller: Caller = m.author.id === me && !m.agent ? 'owner' : 'other'
  const byMe = m.author.id === me
  return (room.agents ?? [])
    .filter((a) => a.owner === me && m.mentions?.includes(a.id) && a.id !== m.agent?.id)
    .filter((a) => byMe || !!a.open)
    .map((a) => ({ agent: a.id, caller }))
}
/** The chain step of an agent's answer to a message. */
export const chainAfter = (m: ChatMessage): number => (m.chain ?? 0) + 1

// ---------- a reaction as an answer ----------
/** How far back an answer to an answer is followed to the person who asked. */
const ASKED_DEPTH = 8
/** The person an agent's answer answered: the author of the message it replies to (an agent's — followed back). */
export function askerOf(answer: ChatMessage, talk: readonly ChatMessage[]): DeviceInfo | undefined {
  let at: ChatMessage | undefined = answer
  for (let i = 0; at?.reply && i < ASKED_DEPTH; i++) {
    const seq: number = at.reply.seq
    at = talk.find((m) => m.seq === seq)
    if (at && !at.agent) return at.author
  }
  return undefined
}
/** The reactions a message's change put: each emoji with the one who put it (there now, not before). */
export function reactionsPut(before: ChatMessage | undefined, after: ChatMessage): Array<{ emoji: string; by: DeviceInfo }> {
  if (!before) return []
  return Object.entries(after.reactions ?? {}).flatMap(([emoji, who]) => who.filter((d) => !(before.reactions?.[emoji] ?? []).some((b) => b.id === d.id)).map((by) => ({ emoji, by })))
}
/**
 * A reaction that calls one's agent — an answer instead of words: on its last message in the room, put by the person
 * that message answered (anyone else's — only seen in the discussion), the agent open to them when it is not its owner.
 */
export function reactionCall(m: ChatMessage, by: DeviceInfo, talk: readonly ChatMessage[], room: Pick<ChatRoom, 'agents'>, me: string): Call | undefined {
  const agent = room.agents?.find((a) => a.id === m.agent?.id && a.owner === me)
  if (!agent || talk.at(-1)?.id !== m.id || askerOf(m, talk)?.id !== by.id) return undefined
  const caller: Caller = by.id === me ? 'owner' : 'other'
  return caller === 'owner' || agent.open ? { agent: agent.id, caller } : undefined
}
/** A reaction's mark — one answer per message and emoji (put again after being taken back — not again). */
export const reactionKey = (m: Pick<ChatMessage, 'room' | 'seq'>, emoji: string) => `${m.room}:${m.seq}:${emoji}`
