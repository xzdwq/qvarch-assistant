import { isComment, type ChatRoom } from '@shared/transport/chat'
import { remoteError } from '@shared/remoteError'
import { deleteChat, feedRoom } from '@renderer/lib/chat'
import { forkChat } from '@renderer/lib/chatActions'
import { openNote } from '@renderer/lib/mentions'
import { chatMd } from '@nb/blocks/chat/model'
import { openComment } from './noteComments'
import { openNoteAt } from './noteGoto'
import { openFile } from './paneLayout'
import { pathOfShared } from './sharedAttachments'
import { homeless } from './treeFacts'
import { loadTree } from './vaultTreeStore'

/** Where the actions show their outcome: a message, where new notes go, the chat looked at whole (shown / put away). */
export interface ChatRoomActionsHost {
  say: (text: string) => void
  targetDir: () => string
  show: (room: string) => void
  /** Whatever chat is looked at, put away. */
  hide: () => void
  /** The chat looked at now ('' — none). */
  shown: () => string
}

/**
 * What a chats' list does with a chat, wherever the list is (the notes' side, the agent panel): opened where it lives
 * (its note at its block; a comment — its note at its place; in no note — looked at whole), given a note, forked,
 * deleted. Each says what went wrong.
 */
export function chatRoomActions(h: ChatRoomActionsHost) {
  const fail = (e: unknown) => h.say(remoteError(e))

  /** The note a chat lives in (a branch — its conversation's), with the room its block shows. */
  async function homeOf(r: ChatRoom): Promise<{ path: string; room: string } | undefined> {
    for (const room of [r.id, ...(r.parent ? [r.parent] : [])]) {
      const path = (await window.qa.vaultNotesWith(`room: ${room}`))[0]
      if (path) return { path, room }
    }
    return undefined
  }
  async function open(r: ChatRoom): Promise<void> {
    feedRoom.value = r.id
    try {
      if (isComment(r)) {
        const path = pathOfShared(r.doc)
        if (!path) return h.say('Документ этого комментария не найден среди заметок')
        h.hide()
        await openNote(path)
        return openComment(path, r.id)
      }
      const home = homeless(r) ? undefined : await homeOf(r)
      if (home) {
        h.hide()
        return await openNoteAt(home.path, `room: ${home.room}`)
      }
      h.show(r.id)
    } catch (e) {
      fail(e)
    }
  }
  /** A note made for a chat in none (where new notes go in the tree), the chat going on there. */
  async function makeNote(r: ChatRoom): Promise<void> {
    try {
      const title = r.title.trim() || 'Чат'
      const path = await window.qa.vaultCreate(h.targetDir(), 'note', title, `# ${title}\n\n${chatMd(r.id, r.title)}\n`)
      await loadTree()
      h.hide()
      openFile(path)
    } catch (e) {
      fail(e)
    }
  }
  const where = () => (h.targetDir() ? `в «${h.targetDir()}»` : 'в корне')
  /** A fork made and looked at. */
  async function fork(r: ChatRoom): Promise<void> {
    try {
      const f = await forkChat(r.id)
      feedRoom.value = f.id
      h.show(f.id)
      h.say(`Форк «${f.title}» создан — заметка для него создаётся по кнопке «Создать заметку»`)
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
      if (h.shown() === r.id) h.hide()
    } catch (e) {
      fail(e)
    }
  }
  return { open, makeNote, fork, remove, where, homeOf }
}
export type ChatRoomActions = ReturnType<typeof chatRoomActions>
