import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** The notes' schedules (this note's new one, every one listed). */
export const view = blockView(lazyView(() => import('./BlockCron.vue')), ['path'])
