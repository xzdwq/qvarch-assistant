import { lazyView } from '../../../lib/lazyView'

/** «Регулярные выражения»'s screen. */
export const view = lazyView(() => import('./RegexTool.vue'))
