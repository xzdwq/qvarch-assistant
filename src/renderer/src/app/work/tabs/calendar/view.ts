import type { WorkTabView } from '../../workTabViews'
import TaskCalendar from '../../../../components/TaskCalendar.vue'

/** «Календарь»'s screen. */
export const view: WorkTabView = {
  view: TaskCalendar,
  bind: ({ settings, open }) => ({ fill: true, workDays: settings.schedule.workDays, onOpenDay: (d: string) => open(d) }),
}
