import type { WorkTab } from '../../workTab'

/** «Аналитика» of «Моя работа»: итоги за период: по дням, видам, атрибутам. */
export const tab: WorkTab = {
  order: 30,
  label: 'Аналитика',
  ai: { tools: ['work_period'] },
}
