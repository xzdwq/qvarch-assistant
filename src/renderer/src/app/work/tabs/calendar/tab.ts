import type { WorkTab } from '../../workTab'

/** «Календарь» of «Моя работа»: недели месяца с событиями по дням. */
export const tab: WorkTab = {
  order: 40,
  label: 'Календарь',
  words: ['календарь', 'calendar', 'месяц', 'month', 'события'],
  ai: { tools: ['work_period'] },
}
