import type { BrowserPanel } from '../browserPanel'

/** Карта API: the requests a site’s pages make — by its traffic, with its Swagger when there is one. */
export const panel: BrowserPanel = {
  order: 30,
  icon: 'map',
  label: 'Карта API',
  title: 'Карта API: какие запросы делают страницы сайта — по трафику, со Swagger, если он есть',
  ai: { tools: ['api_map'] },
}
