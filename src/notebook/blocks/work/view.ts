import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** The work over a period. */
export const workView = blockView(lazyView(() => import('./BlockWork.vue')), ['src', 'path', 'line', 'autofocus', 'onChange'])
