import { lazyView } from '@renderer/lib/lazyView'
import { runnableView } from '../../ui/blockView'

/** A browser scenario: steps, screenshot, trace. */
export const pwView = runnableView(lazyView(() => import('./BlockPw.vue')), ['src', 'path', 'line', 'onChange'], 'value')
