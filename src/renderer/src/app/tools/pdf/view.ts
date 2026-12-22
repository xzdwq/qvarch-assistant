import { lazyView } from '../../../lib/lazyView'

/** «Подпись PDF»'s screen. */
export const view = lazyView(() => import('./PdfSignView.vue'))
