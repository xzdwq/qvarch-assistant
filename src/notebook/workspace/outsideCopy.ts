import { shallowRef } from 'vue'
import { formatOf } from '@shared/transport/sharedFormats'
import { dirOf, noteName } from '../domain/notePaths'
import { loadTree } from './vaultTreeStore'

/** The last thing the person has to know of a file changed outside (the notes screen says it; an object: the same words again are said again). */
export const outsideNotice = shallowRef<{ text: string }>()

/**
 * A file's version from the disk that cannot be put together with what was typed: kept as a note (a board) of its own
 * beside it. A shared one's copy is a plain local file (without the document's mark it would be the same document).
 */
export async function keepOutside(path: string, disk: string): Promise<void> {
  const fmt = formatOf(path)
  const copy = await window.qa.vaultCreate(dirOf(path), fmt?.kind ?? 'note', `${noteName(path)} — версия с диска`, fmt?.docOf(disk) ? fmt.unmark(disk) : disk)
  outsideNotice.value = { text: `«${noteName(path)}» изменена и здесь, и на диске. Ваш текст оставлен, версия с диска — «${noteName(copy)}» рядом` }
  void loadTree().catch(() => undefined)
}
