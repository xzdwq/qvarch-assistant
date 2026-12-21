import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** A loop's head, its settings and passes. */
export const loopView = blockView(lazyView(() => import('./BlockLoop.vue')), ['src', 'path', 'line', 'onChange'])
