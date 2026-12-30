import type { SectionModule } from '../sectionModule'
import { panelFeatures } from './panels/browserPanels'

/** The browser: tabs, checks, the recording, the API map. */
export const section: SectionModule = {
  order: 40,
  icon: 'globe',
  label: 'Браузер',
  words: ['браузер', 'browser', 'сайт', 'страница', 'вкладка', 'интернет', 'web'],
  relates: ['block:browser', 'block:pw'],
  hint: 'Встроенный браузер: проверки, запись, карта API',
  place: 'movable',
  ai: { area: 'browser', features: panelFeatures() },
  opens: { url: 'адрес http(s) в новой вкладке', tabId: 'вкладка' },
}
