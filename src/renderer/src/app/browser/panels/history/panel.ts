import type { BrowserPanel } from '../browserPanel'

/** The history: the pages by days. */
export const panel: BrowserPanel = {
  order: 60,
  icon: 'history',
  label: 'История',
  title: 'История: страницы по дням (Ctrl+H)',
  ai: { none: 'личная история посещений — агент её не читает' },
}
