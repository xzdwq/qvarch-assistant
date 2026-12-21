import { lazyView } from '@renderer/lib/lazyView'
import { runnableView } from '../../ui/blockView'

/** A shell script and what it printed. */
export const shellView = runnableView(lazyView(() => import('./BlockShell.vue')), ['src', 'path', 'line', 'onChange'], 'value')
