import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** A coloured callout with its text. */
export const view = blockView(lazyView(() => import('./BlockCallout.vue')), ['src', 'autofocus', 'onChange', 'onExit'])
