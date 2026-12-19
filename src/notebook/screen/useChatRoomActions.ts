import { ref } from 'vue'
import type { ChatRoom } from '@shared/transport/chat'
import { feedRoom } from '@renderer/lib/chat'
import { chatRoomActions } from '@nb/workspace/chatRoomActions'
import { useNotebookScreen } from './notebookScreen'

/** The chat looked at over the notes (one in no note yet: read whole before a note is made for it). */
export const chatPreview = ref('')

/** The chats' side's actions: the common ones (shown over the notes), and looking at a chat / putting it away. */
export function useChatRoomActions() {
  const { editing, toast } = useNotebookScreen()
  const acts = chatRoomActions({
    say: (t) => toast.say(t),
    targetDir: () => editing.targetDir.value,
    show: (id) => (chatPreview.value = id),
    hide: () => (chatPreview.value = ''),
    shown: () => chatPreview.value,
  })
  const preview = (r: ChatRoom) => void ((feedRoom.value = r.id), (chatPreview.value = r.id))
  /** A chat shown over the notes; the same one again — put away. */
  const togglePreview = (r: ChatRoom) => (chatPreview.value === r.id ? void (chatPreview.value = '') : preview(r))
  return { ...acts, preview, togglePreview }
}
