import { lazyView } from '../../../lib/lazyView'

/** «Сравнение текстов»'s screen. */
export const view = lazyView(() => import('./DiffTool.vue'))
