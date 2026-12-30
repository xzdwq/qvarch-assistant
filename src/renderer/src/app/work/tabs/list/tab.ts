import type { WorkTab } from '../../workTab'

/** «Список» of «Моя работа»: всё за период одним списком с фильтрами. */
export const tab: WorkTab = {
  order: 20,
  label: 'Список',
  words: ['список', 'list', 'записи за период', 'фильтр'],
  ai: { tools: ['work_period', 'work_today'] },
}
