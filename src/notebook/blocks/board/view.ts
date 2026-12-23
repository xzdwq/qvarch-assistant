import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** A board shown live. */
export const view = blockView(lazyView(() => import('./BlockBoard.vue')), ['src', 'onChange'])
