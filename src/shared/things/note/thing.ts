import type { ThingKind } from '../thing'
import { noteNodeName } from '../../notebook/graph'

/** A note of the notebook (its key — its path in the vault). */
export const thing: ThingKind = {
  order: 20,
  title: 'Заметка',
  many: 'Заметки',
  words: ['заметки', 'notes', 'документы'],
  home: 'section:notebook',
  icon: 'note',
  through: 'заметку',
  file: '.md',
  lines: true,
  about: 'заметка блокнота: текст, блоки, свойства, теги',
  node: (path) => ({ kind: 'note', name: noteNodeName(path) }),
}
