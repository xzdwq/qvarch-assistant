import type { SectionModule } from '../sectionModule'
import { workTabFeatures } from './workTabs'

/** «Моя работа»: the tasks, the time, the day (its tabs — modules, tabs/<id>, each saying what the agent does there). */
export const section: SectionModule = {
  order: 10,
  icon: 'checkSquare',
  label: 'Моя работа',
  words: ['работа', 'время', 'work', 'time', 'учёт времени', 'трекинг', 'tracker', 'день'],
  relates: ['block:work'],
  hint: 'Задачи, время и день',
  place: 'bar',
  ai: { area: 'work', features: workTabFeatures() },
  opens: { day: 'день YYYY-MM-DD' },
}
