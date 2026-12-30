import type { BrowserPanel } from '../browserPanel'

/** Проверка: the network, page and console errors of the tabs, their log. */
export const panel: BrowserPanel = {
  order: 10,
  icon: 'bug',
  label: 'Проверка',
  words: ['проверка', 'проверить', 'ошибки', 'check', 'errors', 'баги', 'bugs'],
  title: 'Проверка: ошибки сети, страницы и консоли, журнал',
  ai: { tools: ['browser_check'] },
}
