import type { BenchTool } from '../benchTool'

/** «Подпись PDF» in «Инструменты». */
export const tool: BenchTool = {
  order: 80,
  icon: 'signature',
  label: 'Подпись PDF',
  hint: 'Подписать PDF-документ',
  ai: { none: 'подпись ставит только человек' },
}
