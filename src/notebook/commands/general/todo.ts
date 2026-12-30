import type { GeneralCommand } from '../command'

/** A checklist item (plain Markdown). */
export const command: GeneralCommand = {
  id: 'todo',
  safe: true,
  order: 310,
  group: 'text',
  title: 'Чек-лист',
  hint: 'Пункт с галочкой',
  icon: 'checkSquare',
  words: ['чек-лист', 'чеклист', 'задача', 'todo', 'checkbox', 'checklist', 'галочка'],
  run: () => ({ kind: 'insertText', text: '- [ ] ' }),
  ai: { none: 'обычный Markdown (`- [ ] `): ИИ пишет его сам' },
}
