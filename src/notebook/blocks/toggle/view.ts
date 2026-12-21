import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** A fold: its title and the text it hides. */
export const toggleView = blockView(lazyView(() => import('./BlockToggle.vue')), ['src', 'autofocus', 'onChange', 'onExit'])
