import { chatLink, linksIn, parseChatLink } from '../notebook/links'

/**
 * A chat and its document, both ways: the note holds the chat's link (a click opens the chat). Put in once — the
 * note has it already (anywhere in its text) — its text as it is.
 */
export function withChatLine(text: string, room: { id: string; title: string }): string {
  if (linksIn(text).some((l) => l.kind === 'chat' && parseChatLink(l.target) === room.id)) return text
  return `${text.replace(/\s*$/, '')}${text.trim() ? '\n\n' : ''}Чат: ${chatLink(room.id, room.title)}\n`
}
