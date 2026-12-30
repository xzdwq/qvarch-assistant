import { bookmarkHits } from '@shared/search/bookmarkHits'
import type { LiveSource } from './liveSources'

/** The browser's bookmarks: as they are kept; by words — the ones found, wherever they lie. */
export const source: LiveSource = {
  order: 10,
  title: 'Закладки',
  icon: 'star',
  home: 'section:browser',
  gives: 'url',
  does: 'browser.open',
  verb: 'открыть',
  find: async (q) => bookmarkHits(await window.qa.browser('bookmarks'), q),
}
