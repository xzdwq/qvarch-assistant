import { blockView } from '../../ui/blockView'
import BlockNotes from './BlockNotes.vue'

/** A collection of notes. */
export const notesView = blockView(BlockNotes, ['src', 'path', 'onChange'])
