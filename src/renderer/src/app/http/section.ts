import type { SectionModule } from '../sectionModule'

/** HTTP: the collection of requests. */
export const section: SectionModule = {
  order: 50,
  icon: 'api',
  label: 'HTTP',
  words: ['http', 'запрос', 'запросы', 'request', 'api', 'rest', 'curl', 'postman', 'коллекция'],
  relates: ['block:http'],
  hint: 'Коллекция запросов',
  place: 'inTools',
  ai: { area: 'http' },
  opens: { request: 'id запроса' },
}
