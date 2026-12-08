import { withProp, type PropValue } from '@shared/notebook/noteProps'
import { loadedDoc, setText } from '../../workspace/noteDocs'
import { readonlyPath } from '../../workspace/sharedDocs'

/**
 * A collection's writes into its notes: a property set in another note (a card moved on the board, a box ticked),
 * a new note made with the collection's values. Through the notes' documents: an open one changes as typed into.
 */

/** A note's property set; a note one may only read — an error. */
export async function setNoteProp(path: string, key: string, value: PropValue | undefined): Promise<void> {
  if (readonlyPath(path)) throw new Error('Заметку можно только читать')
  const d = await loadedDoc(path)
  setText(path, withProp(d.text, key, value))
}

/** A new note in a folder with these properties; its path. */
export async function newNoteWith(dir: string, name: string, props: Record<string, PropValue>): Promise<string> {
  let text = `# ${name}\n`
  for (const [k, v] of Object.entries(props)) text = withProp(text, k, v)
  return window.qa.vaultCreate(dir, 'note', name, text)
}
