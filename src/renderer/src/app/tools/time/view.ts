import { lazyView } from '../../../lib/lazyView'

/** «Timestamp»'s screen. */
export const view = lazyView(() => import('./TimestampTool.vue'))
