import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** The note's headings; a click goes to the section. */
export const tocView = blockView(lazyView(() => import('./BlockToc.vue')), ['headings', 'onGo'])
