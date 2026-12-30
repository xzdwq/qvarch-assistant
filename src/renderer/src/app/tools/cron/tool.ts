import { AGENT_DOES_IT, type BenchTool } from '../benchTool'

/** «Cron» in «Инструменты». */
export const tool: BenchTool = {
  order: 60,
  icon: 'repeat',
  label: 'Cron',
  words: ['cron', 'крон', 'расписание', 'schedule'],
  relates: ['block:cron'],
  hint: 'Выражение ↔ расписание словами, ближайшие запуски',
  ai: AGENT_DOES_IT,
}
