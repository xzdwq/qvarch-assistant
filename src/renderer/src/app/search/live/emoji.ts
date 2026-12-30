import type { LiveHit } from '@shared/search/liveRows'
import { loadEmoji, searchEmoji } from '../../../lib/emoji'
import type { LiveSource } from './liveSources'

const ROW = 16
const ROWS = 3
/** The emoji: the ones used last first, or by words. */
export const source: LiveSource = {
  order: 40,
  title: 'Эмодзи',
  icon: 'sparkles',
  home: 'command:emoji',
  gives: 'emoji',
  does: 'notebook.copyEmoji',
  verb: 'скопировать',
  holds: true,
  find: async (q) => {
    const found = searchEmoji(await loadEmoji(), q, ROW * ROWS).map((e) => ({ key: e.u, title: e.u, hint: e.ru }))
    return Array.from({ length: Math.ceil(found.length / ROW) }, (_, i): LiveHit => ({ key: `row${i}`, title: '', values: found.slice(i * ROW, (i + 1) * ROW) }))
  },
}
