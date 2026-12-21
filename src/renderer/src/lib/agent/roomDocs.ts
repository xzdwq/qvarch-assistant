import { withChatLine } from '@shared/agent/chatDoc'
import { roomPaths } from './roomPaths'

/** Where each chat's document is kept (a note of the vault, its path). */
const ROOM_DOCS_KEY = 'qa.agent.roomDocs'

/**
 * A chat of the panel and its document, both ways: the chat's agent works in the note (its results, the project's
 * description go there), the note holds the chat's link (a click opens the chat). The notebook is where a project's
 * knowledge lives.
 */
const roomDocs = roomPaths(ROOM_DOCS_KEY)
export const docOf = roomDocs.of

/** A chat given its document (or none); the note gets the chat's link, written as typed and saved. */
export async function setRoomDoc(room: { id: string; title: string }, path: string | undefined): Promise<void> {
  roomDocs.set(room.id, path)
  if (!path) return
  const [{ noteTextOf }, { setText, save }] = await Promise.all([import('../noteRunAccess'), import('../notebook')])
  const text = await noteTextOf(path)
  const next = withChatLine(text, room)
  if (next === text) return
  setText(path, next)
  await save(path)
}
