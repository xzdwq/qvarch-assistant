import type { ValueType } from '../value'

/** A note, by its path in the notebook. */
export const value: ValueType = {
  title: 'заметка',
  example: 'Папка/План.md',
  thing: 'note',
  read: (t) => (/\.md$/i.test(t.trim()) ? t.trim() : undefined),
  show: (v) => (String(v).split('/').pop() ?? '').replace(/\.md$/i, ''),
}
