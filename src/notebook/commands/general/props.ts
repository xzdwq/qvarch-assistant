import type { GeneralCommand } from '../command'

/** The note's properties (front matter): their panel made at the note's start. */
export const command: GeneralCommand = {
  id: 'props',
  safe: true,
  order: 210,
  group: 'data',
  title: 'Свойства',
  hint: 'Свойства заметки: статус, срок, ответственный, теги — для подборок',
  icon: 'tag',
  words: ['свойства', 'свойство', 'props', 'properties', 'frontmatter', 'метаданные', 'yaml'],
  run: () => ({ kind: 'props' }),
  ai: { none: 'свойства заметки ИИ читает и задаёт инструментами note_props / note_props_set' },
}
