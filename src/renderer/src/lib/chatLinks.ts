import { chatLink } from '@shared/notebook/links'

/**
 * A chat's link copied: `[Название](qvarch://chat/<id>)` — no path of the computer in it, shared safely; it opens the
 * chat for whoever is in it (pasted into a note, a chat, the chats' search, or given to an AI).
 */
export const copyChatLink = (room: { id: string; title: string }): Promise<void> => navigator.clipboard.writeText(chatLink(room.id, room.title))
