import type { ChatRoom } from '../transport/chat'

/** Where the ids of the chats made in the agent panel are kept (this computer: the local ones are own anyway). */
export const OWN_CHATS_KEY = 'qa.agent.ownChats'

/**
 * One's own chats (outside the notes): the local ones and the rooms marked as made in the panel. A room whose note was
 * deleted is not one of them (it stays in the feed, marked as such). Newest first; the ones with no message — last.
 */
export function ownChatRooms(rooms: readonly ChatRoom[], own: ReadonlySet<string>, isLocal: (id: string) => boolean): ChatRoom[] {
  return rooms.filter((r) => isLocal(r.id) || own.has(r.id)).sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0))
}
