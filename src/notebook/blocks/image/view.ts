import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** A picture of the note. */
export const imageView = blockView(lazyView(() => import('./BlockImage.vue')), ['src'])
