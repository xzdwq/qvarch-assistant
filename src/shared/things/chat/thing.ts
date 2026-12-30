import type { ThingKind } from '../thing'

/** A chat (its key — the room’s id): found by its title, its messages are not kept here. */
export const thing: ThingKind = {
  order: 60,
  title: 'Чат',
  many: 'Чаты',
  words: ['чаты', 'chats', 'переписки'],
  home: 'block:chat',
  icon: 'chat',
  through: 'чат',
  about: 'чат: название; сообщения в поиск не входят',
  node: (id) => ({ kind: 'chat', name: id }),
}
