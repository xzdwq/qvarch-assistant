import type { BrowserPanel } from '../browserPanel'

/** The recording of the pages’ requests (XHR / fetch). */
export const panel: BrowserPanel = {
  order: 20,
  icon: 'rec',
  label: 'Запись',
  words: ['запись', 'record', 'recording', 'запись запросов', 'xhr', 'fetch'],
  relates: ['section:http'],
  title: 'Запись запросов страниц (XHR / fetch)',
  ai: { none: 'запись включает человек; запросы сайта агент видит через карту API' },
}
