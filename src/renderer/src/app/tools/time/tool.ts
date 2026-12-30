import { AGENT_DOES_IT, type BenchTool } from '../benchTool'

/** «Timestamp» in «Инструменты». */
export const tool: BenchTool = {
  order: 50,
  icon: 'timer',
  label: 'Timestamp',
  words: ['timestamp', 'время', 'unix', 'дата', 'date', 'часовой пояс', 'timezone', 'iso'],
  hint: 'Unix-время, ISO, RFC, часовые пояса',
  ai: AGENT_DOES_IT,
}
