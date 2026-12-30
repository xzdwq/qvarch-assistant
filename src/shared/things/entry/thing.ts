import type { ThingKind } from '../thing'

/** A block of the day’s timeline (its key — `<day>/<id>`). */
export const thing: ThingKind = {
  order: 50,
  title: 'Блок времени',
  many: 'Время',
  words: ['блоки времени', 'записи времени', 'time', 'entries'],
  home: 'section:work',
  icon: 'clock',
  through: 'блок времени',
  about: 'блок времени в календаре: работа, встреча, запись',
  node: (key) => ({ kind: 'event', name: key.slice(key.indexOf('/') + 1) }),
}
