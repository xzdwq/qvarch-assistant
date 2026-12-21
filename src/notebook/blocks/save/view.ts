import { lazyView } from '@renderer/lib/lazyView'
import { runnableView } from '../../ui/blockView'

/** A variable kept as a file each run: its settings, its last file. */
export const saveView = runnableView(lazyView(() => import('./BlockSave.vue')), ['src', 'path', 'line', 'onChange'], 'value')
