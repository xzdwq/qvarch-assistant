import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** A loop's end. */
export const view = blockView(lazyView(() => import('./BlockLoopEnd.vue')), ['path', 'line'])
