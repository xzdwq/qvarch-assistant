import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** A picture of the note. */
export const view = blockView(lazyView(() => import('./BlockImage.vue')), ['src', 'onChange', 'onDelete'])
