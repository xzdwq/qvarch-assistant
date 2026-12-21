import { lazyView } from '@renderer/lib/lazyView'
import { runnableView } from '../../ui/blockView'

/** A template and the text it fills. */
export const tplView = runnableView(lazyView(() => import('./BlockTpl.vue')), ['src', 'path', 'line', 'inLoop', 'onChange'], 'markdown')
