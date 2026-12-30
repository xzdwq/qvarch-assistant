import { AGENT_DOES_IT, type BenchTool } from '../benchTool'

/** «JSON ↔ YAML» in «Инструменты». */
export const tool: BenchTool = {
  order: 30,
  icon: 'braces',
  label: 'JSON ↔ YAML',
  words: ['yaml', 'json', 'конвертер', 'converter', 'форматирование', 'format'],
  hint: 'Перевод в обе стороны и форматирование',
  ai: AGENT_DOES_IT,
}
