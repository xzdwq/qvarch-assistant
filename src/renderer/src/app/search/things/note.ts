import { openNoteAt } from '@nb/workspace/noteGoto'
import { parseKbRef } from '@shared/notebook/kbChunks'
import { folderOf, type ThingView } from '../thingView'

/** A note: at the place found in its text. */
export const view: ThingView = {
  open: (path, { ref }) => {
    const line = ref ? parseKbRef(ref).lineFrom : undefined
    return openNoteAt(path, line ? { line: line - 1, col: 0, len: 0 } : undefined)
  },
  where: folderOf,
}
