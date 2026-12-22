import { AGENT_DOES_IT, type BenchTool } from '../benchTool'

/** «Регулярные выражения» in «Инструменты». */
export const tool: BenchTool = {
  order: 40,
  icon: 'regex',
  label: 'Регулярные выражения',
  hint: 'Проверка, группы, замена, код',
  ai: AGENT_DOES_IT,
}
