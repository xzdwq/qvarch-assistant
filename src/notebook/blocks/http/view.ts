import { lazyView } from '@renderer/lib/lazyView'
import { runnableView } from '../../ui/blockView'

/** A request and its answer. */
export const view = runnableView(lazyView(() => import('./BlockHttp.vue')), ['src', 'path', 'line', 'onChange'], 'answer')
