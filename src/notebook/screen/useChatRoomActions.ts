import { ref } from 'vue'
import { isComment, type ChatRoom } from '@shared/transport/chat'
import { remoteError } from '@shared/remoteError'
import { deleteChat, feedRoom } from '@renderer/lib/chat'
import { forkChat } from '@renderer/lib/chatActions'
import { openNote } from '@renderer/lib/mentions'
import { chatMd } from '@nb/blocks/chat/model'
import { openComment } from '@nb/workspace/noteComments'
import { openNoteAt } from '@nb/workspace/noteGoto'
import { openFile } from '@nb/workspace/paneLayout'
import { pathOfShared } from '@nb/workspace/sharedAttachments'
import { homeless } from '@nb/workspace/treeFacts'
import { loadTree } from '@nb/workspace/vaultTreeStore'
import { useNotebookScreen } from './notebookScreen'

/** The chat looked at over the notes (one in no note yet: read whole before a note is made for it). */
export const chatPreview = ref('')

/**
 * What the chats' side does with a chat: opened where it lives (its note at its block; a comment — its note at its
 * place), looked at whole, given a note, forked, deleted. Each says what went wrong.
 */
export function useChatRoomActions() {
  const { editing, toast } = useNotebookScreen()
  const fail = (e: unknown) => toast.say(remoteError(e))

  /** The note a chat lives in (a branch — its conversation's), with the room its block shows. */
  async function homeOf(r: ChatRoom): Promise<{ path: string; room: string } | undefined> {
    for (const room of [r.id, ...(r.parent ? [r.parent] : [])]) {
      const path = (await window.qa.vaultNotesWith(`room: ${room}`))[0]
      if (path) return { path, room }
    }
    return undefined
  }
  /** A chat opened where it lives; in no note — looked at whole (a note made from there, if wanted). */
  async function open(r: ChatRoom): Promise<void> {
    feedRoom.value = r.id
    try {
      if (isComment(r)) {
        const path = pathOfShared(r.doc)
        if (!path) return toast.say('Документ этого комментария не найден среди заметок')
        chatPreview.value = ''
        await openNote(path)
        return openComment(path, r.id)
      }
      const home = homeless(r) ? undefined : await homeOf(r)
      if (home) {
        chatPreview.value = ''
        return await openNoteAt(home.path, `room: ${home.room}`)
      }
      chatPreview.value = r.id
    } catch (e) {
      fail(e)
    }
  }
  const preview = (r: ChatRoom) => void ((feedRoom.value = r.id), (chatPreview.value = r.id))
  /** A chat shown over the notes; the same one again — put away. */
  const togglePreview = (r: ChatRoom) => (chatPreview.value === r.id ? void (chatPreview.value = '') : preview(r))
  /** A note made for a chat in none (where new notes go in the tree), the chat going on there. */
  async function makeNote(r: ChatRoom): Promise<void> {
    try {
      const title = r.title.trim() || 'Чат'
      const path = await window.qa.vaultCreate(editing.targetDir.value, 'note', title, `# ${title}\n\n${chatMd(r.id, r.title)}\n`)
      await loadTree()
      chatPreview.value = ''
      openFile(path)
    } catch (e) {
      fail(e)
    }
  }
  const where = () => (editing.targetDir.value ? `в «${editing.targetDir.value}»` : 'в корне')
  /** A fork made and looked at. */
  async function fork(r: ChatRoom): Promise<void> {
    try {
      const f = await forkChat(r.id)
      feedRoom.value = f.id
      chatPreview.value = f.id
      toast.say(`Форк «${f.title}» создан — заметка для него создаётся по кнопке «Создать заметку»`)
    } catch (e) {
      fail(e)
    }
  }
  /** A chat deleted (one's own alone — gone; with others — one leaves it), asked first. */
  async function remove(r: ChatRoom): Promise<void> {
    const alone = r.members.length <= 1
    if (!confirm(alone ? `Удалить чат «${r.title}» со всеми сообщениями?` : `Выйти из чата «${r.title}»? У остальных участников он останется.`)) return
    try {
      await deleteChat(r.id)
      if (chatPreview.value === r.id) chatPreview.value = ''
    } catch (e) {
      fail(e)
    }
  }
  return { open, preview, togglePreview, makeNote, fork, remove, where, homeOf }
}
