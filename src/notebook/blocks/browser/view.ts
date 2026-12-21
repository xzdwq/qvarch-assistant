import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** Live pages in tabs. */
export const browserView = blockView(lazyView(() => import('./BlockBrowser.vue')), ['src', 'path', 'line', 'onChange'])
