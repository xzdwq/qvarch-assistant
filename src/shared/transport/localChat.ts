import { mergeMessages, type ChatAgent, type ChatHistoryItem, type ChatMessage, type ChatRoom, type Outgoing } from './chat'
import { nextWaitingSeq } from './chatOffline'
import { isUuid } from './ids'
import type { DeviceInfo } from './protocol'

/**
 * A chat kept on this computer only: one's own (no one else in it), with one's agents — it needs no server. Its
 * messages numbered here. A person added — it is brought to the server whole (its history, its agents) and goes on
 * there.
 */
export interface LocalChat {
  id: string
  title: string
  agents: ChatAgent[]
  messages: ChatMessage[]
  readSeq: number
  /** A fork: the chat it was copied from. */
  forkOf?: string
  /** When it was made, ms (none — made before this was kept: its first message's time stands for it). */
  createdAt?: number
}
export const isLocalChat = (x: unknown): x is LocalChat => {
  const c = x as LocalChat
  return !!c && typeof c === 'object' && isUuid(c.id) &&typeof c.title === 'string' && Array.isArray(c.agents) && Array.isArray(c.messages) && typeof c.readSeq === 'number'
}
/** The room it is shown as (its owner its only member). */
export function roomOfLocal(c: LocalChat, me: DeviceInfo): ChatRoom {
  const last = c.messages.at(-1)
  const createdAt = c.createdAt ?? c.messages[0]?.at
  return { id: c.id, title: c.title, members: [me], lastSeq: last?.seq ?? 0, readSeq: c.readSeq, createdBy: me.id, ...(createdAt ? { createdAt } : {}),...(last ? { last } : {}), ...(c.agents.length ? { agents: c.agents } : {}), ...(c.forkOf ? { forkOf: c.forkOf } : {}) }
}
/** What a message is written as here: the text, by whom (an agent of one's own — `agent`), with what; its own id (one that waited has it). */
export type LocalPost = Pick<ChatMessage, 'text'> & Partial<Pick<ChatMessage, 'agent' | 'chain' | 'mentions' | 'attach' | 'reply' | 'clientId'>>
/** A message added: the next number, now, by this person (or one's agent). */
export function postLocal(c: LocalChat, me: DeviceInfo, p: LocalPost, at: number): { chat: LocalChat; message: ChatMessage } {
  const seq = (c.messages.at(-1)?.seq ?? 0) + 1
  const message: ChatMessage = { room: c.id, seq, id: crypto.randomUUID(), author: me, at, text: p.text, clientId: p.clientId ?? crypto.randomUUID(), ...(p.agent ? { agent: p.agent } : {}), ...(p.chain ? { chain: p.chain } : {}), ...(p.mentions?.length ? { mentions: p.mentions } : {}), ...(p.attach ? { attach: p.attach } : {}), ...(p.reply ? { reply: p.reply } : {}) }
  return { chat: { ...c, messages: mergeMessages(c.messages, [message]), readSeq: p.agent ? c.readSeq : seq }, message }
}
/**
 * What was written into it while it was being brought to the server (`was` — as it was sent): messages waiting to go
 * after it, by their own ids; an answer to one of them keeps to it.
 */
export function writtenSince(was: LocalChat, now: LocalChat): Outgoing[] {
  const sent = new Set(was.messages.map((m) => m.id))
  const out: Outgoing[] = []
  const waits = new Map<number, number>()
  for (const m of now.messages) {
    if (sent.has(m.id)) continue
    const pseq = nextWaitingSeq({ lastSeq: was.messages.at(-1)?.seq ?? 0 }, out)
    waits.set(m.seq, pseq)
    out.push({ room: now.id, clientId: m.clientId ?? m.id, text: m.text, at: m.at, pseq, ...(m.agent ? { agent: m.agent } : {}), ...(m.chain ? { chain: m.chain } : {}), ...(m.mentions?.length ? { mentions: m.mentions } : {}), ...(m.attach ? { attach: m.attach } : {}), ...(m.reply ? { reply: { ...m.reply, seq: waits.get(m.reply.seq) ?? m.reply.seq } } : {}) })
  }
  return out
}
/** Its messages as the server takes them (files of the room are not here: a local chat has none). */
export const historyOf = (c: LocalChat): ChatHistoryItem[] =>
  c.messages.map((m) => ({ clientId: m.clientId ?? m.id, text: m.text, at: m.at, ...(m.agent ? { agent: m.agent.id } : {}), ...(m.chain ? { chain: m.chain } : {}), ...(m.mentions?.length ? { mentions: m.mentions } : {}), ...(m.attach ? { attach: m.attach } : {}), ...(m.reply ? { reply: m.reply.seq } : {}) }))
