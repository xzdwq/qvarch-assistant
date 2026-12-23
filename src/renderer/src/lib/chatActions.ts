import { CHAT_PAGE, HISTORY_MAX, isFileKind, mentionable, mentionsIn, type ChatAttach, type ChatMessage, type ChatReply, type ChatRoom } from '@shared/transport/chat'
import { forkHistory, forkLocalChat, forkTitle } from '@shared/transport/chatFork'
import type { DeviceInfo } from '@shared/transport/protocol'
import { chatMe, chatOnline, chatPrefs, holdRoom, isHeld, postMessage, publishLocal, renameLocal, roomOf, showKept, upsertRoom } from './chat'
import { keepLocal, localChat } from './localChatRooms'
import { markOwnChat, ownChatIds } from './ownChats'
import { serverCall } from './transport'
import { placesOf, setRoomPlaces } from './agent/places'
import { pickLastIn } from '@nb/blocks/chat/pickedAddressees'

/**
 * What one does with chats besides writing: a chat of one's own made, renamed (by its maker), people added (the
 * main conversation with them goes on, or this one becomes its branch), a chat told or silenced, a block's result sent.
 */

/**
 * A new chat of one's own (no one else in it yet), by its own id: made on the server now — or, with no server, held
 * here (`held` — its block keeps the title then) and made once the server is there.
 */
export async function newChat(title: string): Promise<{ id: string; held: boolean }> {
  const id = crypto.randomUUID()
  // (it starts with the AI picked last; the chats there were keep theirs)
  pickLastIn(id)
  if (!chatOnline.value) {
    holdRoom(id, title)
    return { id, held: true }
  }
  upsertRoom(await serverCall('chat.create', { id, title }))
  return { id, held: false }
}
export async function renameChat(room: string, title: string): Promise<void> {
  if (isHeld(room)) return renameLocal(room, title)
  upsertRoom(await serverCall('chat.rename', { room, title }))
}
/** The people one may add: those one shares a chat or a shared note with. */
export const chatPeople = (): Promise<DeviceInfo[]> => serverCall('chat.people', {})
/** The main conversation with one person (none — never talked). */
export const mainWith = (device: string): Promise<ChatRoom | null> => serverCall('chat.main', { device })
/** A person added: this chat a branch of the main conversation with them — or the main one goes on (returned then). */
export async function addPerson(room: string, device: string, as: 'branch' | 'main'): Promise<ChatRoom> {
  // a chat kept here: brought to the server whole first (its history, its agents)
  if (isHeld(room)) await publishLocal(room)
  const r = await serverCall('chat.add', { room, device, as })
  upsertRoom(r)
  return r
}

/**
 * A chat forked: a new chat of one's own with its whole history as it is now (and one's agents in it). A chat kept
 * here — forked here; the server's — on the server (no connection — said so).
 */
/** A fork of a chat (its history, one's agents) — in the same folders of the computer as the chat. */
export async function forkChat(room: string): Promise<ChatRoom> {
  const fork = await copyChat(room)
  const list = placesOf(room)
  if (list.length) setRoomPlaces(fork.id, list)
  return fork
}
async function copyChat(room: string): Promise<ChatRoom> {
  const src = roomOf(room)
  if (!src) throw new Error('Чата нет')
  const local = localChat(room)
  if (local) {
    const c = await keepLocal(forkLocalChat(local, crypto.randomUUID(), () => crypto.randomUUID()))
    showKept(c)
    return roomOf(c.id)!
  }
  if (!chatOnline.value) throw new Error('Нет связи с сервером — форк чата сервера делается при связи')
  // the whole history, page by page from the newest (at most what a fork takes)
  const all: ChatMessage[] = []
  for (let before: number | undefined; all.length < HISTORY_MAX; ) {
    const page = await serverCall('chat.history', { room, ...(before ? { before } : {}), limit: CHAT_PAGE * 4 })
    all.unshift(...page)
    if (page.length < CHAT_PAGE * 4 || !page.length) break
    before = page[0].seq
  }
  const me = chatMe.value
  const mine = (src.agents ?? []).filter((a) => a.owner === me)
  const r = await serverCall('chat.create', { id: crypto.randomUUID(), title: forkTitle(src.title), forkOf: room, agents: mine.map((a) => ({ id: a.id, name: a.name })), history: forkHistory(all, me, new Set(mine.map((a) => a.id))) })
  upsertRoom(r)
  // (a fork of one's own chat is one's own too: it stays in the panel's list)
  if (ownChatIds.value.has(room)) markOwnChat(r.id)
  return r
}

/** A chat's notifications: on, off, or as all chats (undefined). */
export async function setChatNotify(room: string, on: boolean | undefined): Promise<void> {
  const rooms = { ...chatPrefs.value.rooms }
  if (on === undefined) delete rooms[room]
  else rooms[room] = on
  const s = await window.qa.updateSettings({ chat: { rooms } })
  chatPrefs.value = s.chat
}

/** An attachment sent into a chat — a block's result, a file (with words, or none; the members they mention told). */
export async function sendAttach(room: string, attach: ChatAttach, text = '', reply?: ChatReply): Promise<void> {
  const r = roomOf(room)
  const mentions = r ? mentionsIn(text, mentionable(r)) : []
  if (isHeld(room) && isFileKind(attach.kind)) throw new Error('Файлы отправляются через сервер — этот чат пока только на этом компьютере')
  await postMessage(room, { text, attach: JSON.parse(JSON.stringify(attach)) as ChatAttach, ...(mentions.length ? { mentions } : {}), ...(reply ? { reply } : {}) })
}
