import { AGENT_DOES_IT, type BenchTool } from '../benchTool'

/** «Timestamp» in «Инструменты». */
export const tool: BenchTool = {
  order: 50,
  icon: 'timer',
  label: 'Timestamp',
  hint: 'Unix-время, ISO, RFC, часовые пояса',
  ai: AGENT_DOES_IT,
}
