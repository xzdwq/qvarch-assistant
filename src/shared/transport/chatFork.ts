import { attachWord, authorName, HISTORY_MAX, isFileKind, TITLE_MAX, type ChatHistoryItem, type ChatMessage } from './chat'
import type { LocalChat } from './localChat'

/**
 * A chat forked: a new chat of one's own with the history as it is now — it goes its own way (an AI asked something
 * else from the same point). The server takes one's own messages only: the others' are written as quotes of theirs
 * (their name first); a file is named, not copied (the new chat has none of the old one's files).
 */

/** Where a chat came from: a branch — its main conversation, a fork — its original (gone — named so). */
export interface ChatOrigin {
  id: string
  kind: 'branch' | 'fork'
  title: string
  /** In words, for a hint: «Ветка разговора», «Форк чата». */
  what: string
}
export function chatOrigin(r: { parent?: string; forkOf?: string }, titleOf: (id: string) => string | undefined): ChatOrigin | undefined {
  const id = r.parent ?? r.forkOf
  if (!id) return undefined
  const kind = r.parent ? 'branch' : 'fork'
  return { id, kind, title: titleOf(id) ?? 'чат недоступен', what: kind === 'branch' ? 'Ветка разговора' : 'Форк чата' }
}

/** A fork's title. */
export const forkTitle = (title: string): string => `${title.trim() || 'Чат'} · форк`.slice(0, TITLE_MAX)

/**
 * The messages as a fork's history (the newest `HISTORY_MAX`): one's own and one's agents' as they were; the others'
 * — with their name; a reply — to its message among these (none — not among them).
 */
export function forkHistory(messages: readonly ChatMessage[], me: string, myAgents: ReadonlySet<string>): ChatHistoryItem[] {
  const list = messages.slice(-HISTORY_MAX)
  const numberOf = new Map(list.map((m, i) => [m.seq, i + 1]))
  return list.map((m) => {
    const mine = m.author.id === me && (!m.agent || myAgents.has(m.agent.id))
    const file = m.attach && isFileKind(m.attach.kind)
    const fileText = file && m.attach ? `[${attachWord(m.attach)}]` : ''
    const body = [m.text, fileText].filter(Boolean).join(' ')
    const text = mine ? body : `**${authorName(m)}:** ${body}`
    const reply = m.reply && numberOf.get(m.reply.seq)
    return {
      clientId: `fork-${m.id}`,
      text,
      at: m.at,
      ...(mine && m.agent ? { agent: m.agent.id } : {}),
      ...(mine && m.chain ? { chain: m.chain } : {}),
      ...(m.mentions?.length ? { mentions: m.mentions } : {}),
      ...(m.attach && !file ? { attach: m.attach } : {}),
      ...(reply ? { reply } : {}),
    }
  })
}

/** A chat kept on this computer forked into another kept here (its messages copied under the new chat's id). */
export function forkLocalChat(c: LocalChat, id: string, newId: () => string, now = Date.now()): LocalChat {
  const messages = c.messages.map((m) => ({ ...m, room: id, id: newId(), clientId: newId() }))
  return { id, title: forkTitle(c.title), agents: c.agents.map((a) => ({ ...a })), messages, readSeq: messages.at(-1)?.seq ?? 0, forkOf: c.id, createdAt: now }
}
