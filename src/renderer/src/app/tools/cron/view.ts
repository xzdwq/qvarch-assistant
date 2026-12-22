import { lazyView } from '../../../lib/lazyView'

/** «Cron»'s screen. */
export const view = lazyView(() => import('./CronTool.vue'))
