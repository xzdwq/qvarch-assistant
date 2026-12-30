import type { WorkTab } from '../../workTab'

/** «Аналитика» of «Моя работа»: итоги за период: по дням, видам, атрибутам. */
export const tab: WorkTab = {
  order: 30,
  label: 'Аналитика',
  words: ['аналитика', 'отчёты', 'reports', 'analytics', 'итоги', 'статистика', 'табель', 'timesheet'],
  relates: ['block:work'],
  ai: { tools: ['work_period'] },
}
