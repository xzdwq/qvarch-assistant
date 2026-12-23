import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** Data (JSON / YAML) published under its name. */
export const view = blockView(lazyView(() => import('./BlockData.vue')), ['src', 'path', 'onChange'])
