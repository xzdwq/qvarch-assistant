import type { WorkTabView } from '../../workTabViews'
import TaskList from './TaskList.vue'

/** «Jira»'s screen. */
export const view: WorkTabView = {
  view: TaskList,
  bind: ({ open, openSettings }) => ({ onSettings: openSettings, onOpenDay: (d: string) => open(d) }),
}
