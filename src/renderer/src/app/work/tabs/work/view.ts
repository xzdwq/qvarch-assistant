import type { WorkTabView } from '../../workTabViews'
import WorkBoard from './WorkBoard.vue'

/** «Работа»'s screen. */
export const view: WorkTabView = {
  view: WorkBoard,
  bind: ({ settings, focus, open }) => ({ settings, focus, onOpenDay: open }),
}
