import { computed } from 'vue'
import { OWN_CHATS_KEY, PINNED_CHATS_KEY, ownChatRooms, withPin } from '@shared/agent/ownChats'
import { NEW_CHAT_TITLE } from '@shared/agent/chatTitle'
import { chatRooms, showKept } from './chat'
import { isLocal, makeLocal } from './localChatRooms'
import { storedRef } from './storedRef'
import { pickLastIn } from '@nb/blocks/chat/pickedAddressees'

/** The rooms made in the agent panel (on this computer; the local chats are one's own anyway). */
const marked = storedRef<string[]>(OWN_CHATS_KEY, [])
export const ownChatIds = computed<ReadonlySet<string>>(() => new Set(marked.value))
/** One's own chats now (outside the notes), newest first. */
export const ownRooms = computed(() => ownChatRooms(chatRooms.value, ownChatIds.value, isLocal))

/** A room marked as one's own chat (made in the panel). */
export function markOwnChat(id: string): void {
  if (!marked.value.includes(id)) marked.value = [...marked.value, id]
}

/** A new empty chat of one's own, kept on this computer (one's agents come into it by themselves); its id. */
export async function newOwnChat(): Promise<string> {
  const id = crypto.randomUUID()
  // (it starts with the AI picked last; the chats there were keep theirs)
  pickLastIn(id)
  showKept(await makeLocal(id, NEW_CHAT_TITLE))
  markOwnChat(id)
  return id
}

/** The chats pinned in the panel's list (on this computer), the latest pinned first. */
export const pinnedChats = storedRef<string[]>(PINNED_CHATS_KEY, [])
export const isPinned = (id: string): boolean => pinnedChats.value.includes(id)
export const setPinned = (id: string, on: boolean): void => void (pinnedChats.value = withPin(pinnedChats.value, id, on))
