import type { WorkTab } from '../../workTab'

/** «Работа» of «Моя работа»: неделя и день: таймлайн, лента событий, быстрое добавление. */
export const tab: WorkTab = {
  order: 10,
  label: 'Работа',
  words: ['день', 'неделя', 'таймлайн', 'today', 'сегодня', 'week', 'timeline'],
  ai: { tools: ['work_today', 'work_block_add', 'work_block_edit', 'work_block_delete', 'work_shift', 'work_track'] },
}
