import { lazyView } from '@renderer/lib/lazyView'
import { runnableView } from '../../ui/blockView'

/** Another note's values taken in: the note, run first or not, the names it gave. */
export const valuesView = runnableView(lazyView(() => import('./BlockValues.vue')), ['src', 'path', 'line', 'onChange'], 'value')
