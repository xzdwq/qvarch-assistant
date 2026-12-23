import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** A value of the context shown live. */
export const view = blockView(lazyView(() => import('./BlockRef.vue')), ['src', 'path', 'line', 'onChange'])
