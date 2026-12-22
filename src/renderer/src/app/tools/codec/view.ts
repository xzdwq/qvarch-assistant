import { lazyView } from '../../../lib/lazyView'

/** «Кодировки»'s screen. */
export const view = lazyView(() => import('./CodecTool.vue'))
