import type { RunnableBlockSpec } from '../../domain/blockSpec'
import { fixedHeight } from '../detectors'
import { valuesMd } from './model'
import { VALUES_GUIDE } from './ai'

/** «Значения заметки» (```values): another note run (or its last results) — its values under this block's name. */
export const spec: RunnableBlockSpec<'values'> = {
  kind: 'values',
  title: 'Значения заметки',
  detect: { by: 'fence', matches: ({ info }) => info.lang === 'values' },
  estimateHeight: fixedHeight(80),
  runnable: true,
  chip: 'note',
  serialInLoop: false,
  test: false,
  rawEditable: true,
  ai: { guide: VALUES_GUIDE },
  commands: [
    {
      id: 'values',
      order: 120,
      group: 'data',
      title: 'Значения заметки',
      hint: 'Выполнить другую заметку (её текст не меняется) и взять её значения: {{имя.employees.body}}',
      icon: 'link',
      words: ['значения', 'заметка', 'другая заметка', 'связанная', 'values', 'note', 'import', 'импорт', 'взять', 'контекст'],
      run: (c) => ({ kind: 'insertBlock', markdown: valuesMd(c.freeName('src')) }),
    },
  ],
}
