import { lazyView } from '@renderer/lib/lazyView'
import { runnableView } from '../../ui/blockView'

/** Code and what it returned. */
export const codeView = runnableView(lazyView(() => import('./BlockCode.vue')), ['src', 'path', 'line', 'onChange'], 'value')
