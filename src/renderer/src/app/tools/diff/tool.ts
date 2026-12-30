import { AGENT_DOES_IT, type BenchTool } from '../benchTool'

/** «Сравнение текстов» in «Инструменты». */
export const tool: BenchTool = {
  order: 10,
  icon: 'diff',
  label: 'Сравнение текстов',
  words: ['сравнение', 'сравнить', 'diff', 'compare', 'отличия', 'разница'],
  hint: 'Два текста или JSON: что изменилось',
  ai: AGENT_DOES_IT,
}
