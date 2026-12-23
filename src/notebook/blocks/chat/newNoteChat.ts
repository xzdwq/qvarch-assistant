import { chatTitleOf } from '@shared/transport/chat'
import { serverCall } from '@renderer/lib/transport'
import { newChat } from '@renderer/lib/chatActions'
import { noteName } from '@nb/domain/notePaths'
import { spaceOfPath } from '@nb/workspace/sharedDocs'

/**
 * A new chat for a note: a shared note's — of its space (its members); a plain note's — one's own alone (people
 * added later), with no server too — then `held` is its title, kept in the block until the server makes it.
 */
export async function newNoteChat(notePath: string, title = ''): Promise<{ id: string; held?: string }> {
  const space = spaceOfPath(notePath)
  const name = title || chatTitleOf(noteName(notePath), new Date())
  if (space) return { id: (await serverCall('space.chat', { space: space.id, title: name })).id }
  const made = await newChat(name)
  return made.held ? { id: made.id, held: name } : { id: made.id }
}
