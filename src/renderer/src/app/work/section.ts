import type { SectionModule } from '../sectionModule'

/** «Моя работа»: the tasks, the time, the day. */
export const section: SectionModule = {
  order: 10,
  icon: 'checkSquare',
  label: 'Моя работа',
  hint: 'Задачи, время и день',
  place: 'bar',
  ai: { area: 'work' },
  opens: { day: 'день YYYY-MM-DD' },
}
