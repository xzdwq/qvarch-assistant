import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** A set of test files. */
export const view = blockView(lazyView(() => import('./BlockFiles.vue')), ['src', 'path', 'onChange'])
