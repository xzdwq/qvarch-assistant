import type { BenchTool } from '../benchTool'

/** «Буфер обмена» in «Инструменты». */
export const tool: BenchTool = {
  order: 70,
  icon: 'clipboard',
  label: 'Буфер обмена',
  words: ['буфер', 'clipboard', 'копирование', 'скопированное', 'история буфера'],
  hint: 'Всё, что вы копировали',
  ai: { none: 'личная история буфера — агент её не читает' },
}
