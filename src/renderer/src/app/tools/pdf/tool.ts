import type { BenchTool } from '../benchTool'

/** «Подпись PDF» in «Инструменты». */
export const tool: BenchTool = {
  order: 80,
  icon: 'signature',
  label: 'Подпись PDF',
  words: ['pdf', 'подпись', 'подписать', 'sign', 'signature'],
  hint: 'Подписать PDF-документ',
  ai: { none: 'подпись ставит только человек' },
}
