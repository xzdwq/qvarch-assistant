import type { WorkTabView } from '../../workTabViews'
import ReportsView from './ReportsView.vue'

/** «Аналитика»'s screen. */
export const view: WorkTabView = {
  view: ReportsView,
  bind: ({ open }) => ({ onGo: open }),
}
