import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** A collection of notes. */
export const notesView = blockView(lazyView(() => import('./BlockNotes.vue')), ['src', 'path', 'onChange'])
