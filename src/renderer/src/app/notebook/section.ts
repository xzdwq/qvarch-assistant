import type { SectionModule } from '../sectionModule'

/** The notebook: notes with runnable blocks. */
export const section: SectionModule = {
  order: 20,
  icon: 'notebook',
  label: 'Блокнот',
  words: ['блокнот', 'заметки', 'notebook', 'notes', 'документы', 'markdown'],
  hint: 'Заметки, исполняемые блоки, доски',
  place: 'movable',
  ai: { area: 'notebook' },
  opens: { note: 'путь заметки' },
}
