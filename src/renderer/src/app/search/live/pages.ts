import type { LiveSource } from './liveSources'

const PAGES_MAX = 5
const PAGES_MIN = 2
/** The browser's bookmarks and history by words. */
export const source: LiveSource = {
  order: 30,
  title: 'Страницы',
  icon: 'globe',
  everywhere: true,
  gives: 'url',
  does: 'browser.open',
  verb: 'открыть',
  find: async (q) => (q.length < PAGES_MIN ? [] : (await window.qa.browser('suggest', q)).slice(0, PAGES_MAX).map((p) => ({ key: p.url, title: p.title || p.url, hint: p.url }))),
}
