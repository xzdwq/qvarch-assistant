import { lazyView } from '../../../lib/lazyView'

/** «JSON ↔ YAML»'s screen. */
export const view = lazyView(() => import('./YamlTool.vue'))
