import { chatLink } from '@shared/notebook/links'
import { isComment } from '@shared/transport/chat'
import { chatRooms } from '@renderer/lib/chat'
import { hasWords, queryWords, type LinkSourceView } from '../linkSource'

/** The chats the query names by their title or people (no comment threads). */
export const view: LinkSourceView = {
  find(query, limit) {
    const w = queryWords(query)
    return chatRooms.value
      .filter((r) => !isComment(r) && hasWords(`${r.title} ${r.members.map((m) => m.name).join(' ')}`, w))
      .slice(0, limit)
      .map((r) => ({ label: r.title || 'чат', item: chatLink(r.id, r.title) }))
  },
}
