import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** A chart: of its own table or of a table of the note (its path — to read that table). */
export const view = blockView(lazyView(() => import('./BlockChart.vue')), ['src', 'path', 'autofocus', 'onChange'])
