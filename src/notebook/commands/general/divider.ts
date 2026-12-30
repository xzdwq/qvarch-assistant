import type { GeneralCommand } from '../command'

/** A horizontal rule (plain Markdown). */
export const command: GeneralCommand = {
  id: 'divider',
  safe: true,
  order: 330,
  group: 'text',
  title: 'Разделитель',
  hint: 'Горизонтальная линия',
  icon: 'rows',
  words: ['разделитель', 'линия', 'divider', 'hr', 'line', 'separator'],
  run: () => ({ kind: 'insertBlock', markdown: '---' }),
  ai: { none: 'обычный Markdown (`---`): ИИ пишет его сам' },
}
