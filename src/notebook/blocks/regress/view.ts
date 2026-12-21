import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** A folder's tests run one after another. */
export const regressView = blockView(lazyView(() => import('./BlockRegress.vue')), ['src', 'path', 'onChange'])
