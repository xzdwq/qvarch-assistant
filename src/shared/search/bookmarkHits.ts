import type { Bookmark } from '../browser/tabs'
import { isNamed, matchWeight, queryStems } from '../things/matchWords'
import type { LiveHit } from './liveRows'

/** The browser's bookmarks as the search line shows them. */

const FOUND_MAX = 12
const nameOf = (b: Bookmark): string => b.title || b.url || 'Без названия'
/** A page's row: its own (one address may be kept in several folders), its value — the address. */
const pageHit = (b: Bookmark, url: string): LiveHit => ({ id: b.id, key: url, title: nameOf(b), hint: url })

/** The tree as rows, each after its folder. */
const treeOf = (list: readonly Bookmark[], depth = 0): LiveHit[] =>
  list.flatMap((b): LiveHit[] => {
    if (b.children) return [{ key: b.id, title: nameOf(b), hint: b.children.length ? '' : 'пусто', depth, folder: true }, ...treeOf(b.children, depth + 1)]
    return b.url ? [{ ...pageHit(b, b.url), depth }] : []
  })

/** The pages with their folders' names. */
const flat = (list: readonly Bookmark[], path: readonly string[] = []): Array<{ hit: LiveHit; path: string }> =>
  list.flatMap((b) => (b.children ? flat(b.children, [...path, nameOf(b)]) : b.url ? [{ hit: pageHit(b, b.url), path: path.join(' / ') }] : []))

/** No words — as they are kept; by words — the ones found, wherever they lie. */
export function bookmarkHits(all: readonly Bookmark[], query: string): LiveHit[] {
  if (!query) return treeOf(all)
  const stems = queryStems(query)
  return flat(all)
    .map((x) => ({ ...x, weight: matchWeight(x.hit.title, `${x.hit.key} ${x.path}`, stems, query) }))
    .filter((x) => isNamed(x.weight))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, FOUND_MAX)
    .map(({ hit, path }) => ({ ...hit, place: path }))
}
