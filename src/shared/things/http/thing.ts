import type { ThingKind } from '../thing'

/** A request or a folder of the HTTP section (its key — its id). */
export const thing: ThingKind = {
  order: 40,
  title: 'HTTP-запрос',
  many: 'HTTP-запросы',
  words: ['http-запросы', 'requests', 'запросы'],
  home: 'section:http',
  icon: 'api',
  through: 'HTTP-запрос',
  about: 'запрос или папка запросов раздела HTTP',
  node: (id) => ({ kind: 'http', name: id }),
}
