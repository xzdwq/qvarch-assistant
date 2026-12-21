import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** An editable table (filled from a value of the note when asked). */
export const tableView = blockView(lazyView(() => import('./BlockTable.vue')), ['src', 'path', 'line', 'autofocus', 'onChange', 'onExit'])
