import { normal, otherLayout } from '../things/matchWords'
import type { AppFeature } from '../things/feature'
import { once, type SearchGroup, type SearchLabel } from './rows'

/** Under a feature's name what lives in it is shown: its own words of the query, the groups' places. */

const NAME_MIN = 3
/**
 * What a query asks of a feature named first in it: «браузер слово» — «слово», «браузер» — '' (its name begun is enough);
 * undefined — it is not named.
 */
export function askedOf(f: Pick<AppFeature, 'title' | 'words'>, query: string): string | undefined {
  const ask = (q: string): string | undefined => {
    const low = normal(q)
    const names = [f.title, ...f.words].map(normal)
    if (low.length >= NAME_MIN && names[0].startsWith(low)) return ''
    const name = names.filter((n) => low === n || low.startsWith(`${n} `)).sort((a, b) => b.length - a.length)[0]
    return name === undefined ? undefined : q.slice(name.length).trim()
  }
  const text = query.trim()
  const other = otherLayout(text)
  return ask(text) ?? (other === undefined ? undefined : ask(other))
}

export interface LineParts {
  /** What the app's search found (resultGroups). */
  found: readonly SearchGroup[]
  /** What can be done with a value typed (`valueFirst` — sooner than what is found) or a label's. */
  value?: SearchGroup
  valueFirst?: boolean
  given?: SearchGroup
  exact?: SearchGroup
  loose?: SearchGroup
  /** What lives in a function (`of`) named (the browser's bookmarks). */
  homes?: { of: string; groups: readonly SearchGroup[] }
  /** The other live sources. */
  live?: readonly SearchGroup[]
}
/** What was found before the place of what lives in a function, and after it: right under the function itself. */
function around(found: readonly SearchGroup[], of: string): [SearchGroup[], SearchGroup[]] {
  const g = found.findIndex((x) => x.key === 'features')
  const row = found[g]?.rows.findIndex((r) => r.key === of) ?? -1
  if (row < 0) return [found.slice(0, g + 1), found.slice(g + 1)]
  const { rows } = found[g]
  return [[...found.slice(0, g), { ...found[g], title: 'Функции', rows: rows.slice(0, row + 1) }], [{ ...found[g], key: 'features-more', title: found[g].title.replace('Функции', 'Другие функции'), rows: rows.slice(row + 1) }, ...found.slice(g + 1)]]
}
/** The groups as the line shows them: what was named, what lives in it, the rest; every row once. */
export function lineGroups(p: LineParts, labels: readonly SearchLabel[]): SearchGroup[] {
  const homes = p.homes?.groups ?? []
  const [before, after] = homes.length ? around(p.found, p.homes!.of) : [p.found, []]
  const some = (...groups: Array<SearchGroup | false | undefined>): SearchGroup[] => groups.filter((g): g is SearchGroup => !!g)
  return once(
    [...some(p.valueFirst && p.value, p.exact, p.given), ...before, ...homes, ...after, ...some(!p.valueFirst && p.value, p.loose), ...(p.live ?? [])],
    new Set(labels.map((l) => l.id)),
  )
}
