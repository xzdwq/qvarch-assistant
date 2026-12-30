import type { ThingKind } from '../thing'
import { noteNodeName } from '../../notebook/graph'

/** A board of the notebook (its key — its path): found by its name. */
export const thing: ThingKind = {
  order: 30,
  title: 'Доска',
  many: 'Доски',
  words: ['доски', 'boards', 'схемы', 'whiteboard'],
  home: 'section:notebook',
  icon: 'presentation',
  through: 'доску',
  file: '.qboard',
  about: 'доска блокнота — полотно для схем; ищется по названию',
  node: (path) => ({ kind: 'note', name: noteNodeName(path) }),
}
