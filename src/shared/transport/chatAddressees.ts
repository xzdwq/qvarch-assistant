import { mentionsIn, type ChatAgent } from './chat'

/**
 * The AI a person's messages in a chat go to (picked at its input once — kept for every message after, until another
 * is picked or none): each message gets its mention (`@Имя`) in front, as if typed. What is typed wins: a message
 * that mentions an agent itself goes to that one only (once — the pick stays).
 */

/** The picked one, if it may be addressed now (still in the room, callable by oneself). */
export const addresseeIn = (picked: string | undefined, callable: readonly ChatAgent[]): ChatAgent | undefined => (picked ? callable.find((a) => a.id === picked) : undefined)

/** The text as sent: the addressee's mention put in front — unless the text calls an agent of the room itself. */
export function withAddressee(text: string, addressee: ChatAgent | undefined, roomAgents: readonly ChatAgent[]): string {
  if (!addressee || mentionsIn(text, roomAgents).length) return text
  const body = text.trim()
  return body ? `@${addressee.name} ${body}` : `@${addressee.name}`
}
