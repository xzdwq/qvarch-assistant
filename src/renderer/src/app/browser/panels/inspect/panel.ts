import { INSPECT_MENU } from '../../../../../../shared/browser/inspect/inspectMenu'
import type { BrowserPanel } from '../browserPanel'

/** The inspector: the log of actions, requests, errors, the site’s breakdown (its menu — its parts). */
export const panel: BrowserPanel = {
  order: 50,
  icon: 'pointer',
  label: 'Инспектор',
  words: ['инспектор', 'inspector', 'devtools', 'сеть', 'network', 'элементы', 'разбор сайта'],
  title: 'Инспектор: журнал действий, запросы, ошибки, разбор сайта',
  ai: { tools: ['page_inspect', 'page_look', 'page_perf'] },
  parts: INSPECT_MENU,
}
