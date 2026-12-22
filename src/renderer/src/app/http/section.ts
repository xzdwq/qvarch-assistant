import type { SectionModule } from '../sectionModule'

/** HTTP: the collection of requests. */
export const section: SectionModule = {
  order: 50,
  icon: 'api',
  label: 'HTTP',
  hint: 'Коллекция запросов',
  place: 'inTools',
  ai: { area: 'http' },
  opens: { request: 'id запроса' },
}
