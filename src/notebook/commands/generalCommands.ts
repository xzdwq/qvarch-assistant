import { toggleCodeBlock } from '../editor/toolbar/formatEdits'
import { formatDate } from '../../shared/dateFormat'
import type { NoteCommand } from './command'

/** The «@» commands that are not a block kind's: plain Markdown and the sub-menus of their own. */

export const emojiCommand: NoteCommand = {
  id: 'emoji',
  title: 'Эмодзи',
  hint: 'Выбрать эмодзи — пишите название по-русски или по-английски',
  icon: 'sparkles',
  keys: ['эмодзи', 'эмоджи', 'emoji', 'смайл', 'smile', 'smiley'],
  run: (c) => ({ kind: 'insertText', text: c.latin ? '@emoji ' : '@эмодзи ', keepMenu: true }),
  // (in a template the emoji itself goes as a word)
  preset: false,
}
export const todoCommand: NoteCommand = {
  id: 'todo',
  title: 'Чек-лист',
  hint: 'Пункт с галочкой',
  icon: 'checkSquare',
  keys: ['чек-лист', 'чеклист', 'задача', 'todo', 'checkbox', 'checklist', 'галочка'],
  run: () => ({ kind: 'insertText', text: '- [ ] ' }),
}
export const codeFenceCommand: NoteCommand = {
  id: 'code',
  title: 'Код',
  hint: 'Блок кода с подсветкой и форматированием',
  icon: 'code',
  keys: ['код', 'code', 'snippet', 'sql', 'json'],
  run: () => ({ kind: 'insertText', text: '```', complete: true }),
  // (from a template: an empty fence, closed)
  preset: () => ({ kind: 'insertBlock', markdown: '```\n\n```' }),
  edit: toggleCodeBlock,
}
export const dividerCommand: NoteCommand = {
  id: 'divider',
  title: 'Разделитель',
  hint: 'Горизонтальная линия',
  icon: 'rows',
  keys: ['разделитель', 'линия', 'divider', 'hr', 'line', 'separator'],
  run: () => ({ kind: 'insertBlock', markdown: '---' }),
}
export const dateCommand: NoteCommand = {
  id: 'date',
  title: 'Дата',
  hint: 'Сегодняшняя дата — значок рядом с ней меняет дату, время и формат',
  icon: 'calendar',
  keys: ['дата', 'сегодня', 'date', 'today', 'now'],
  run: (c) => {
    const d = c.now()
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return { kind: 'insertText', text: `${formatDate({ day, time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }, c.dateFormat())} ` }
  },
}
/** The note's properties (front matter): their panel made at the note's start. */
export const propsCommand: NoteCommand = {
  id: 'props',
  title: 'Свойства',
  hint: 'Свойства заметки: статус, срок, ответственный, теги — для подборок',
  icon: 'tag',
  keys: ['свойства', 'свойство', 'props', 'properties', 'frontmatter', 'метаданные', 'yaml'],
  run: () => ({ kind: 'props' }),
}
