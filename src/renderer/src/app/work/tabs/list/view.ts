import type { WorkTabView } from '../../workTabViews'
import WorkList from './WorkList.vue'

/** «Список»'s screen. */
export const view: WorkTabView = {
  view: WorkList,
  bind: ({ open }) => ({ onOpenDay: open }),
}
