import { lazyView } from '../../../lib/lazyView'

/** «Буфер обмена»'s screen. */
export const view = lazyView(() => import('./ClipTool.vue'))
