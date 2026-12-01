import type { Bookmark, HistoryItem } from './tabs'

/**
 * The address line's suggestions, ranked as a browser does: first how the words meet the address (its very start —
 * what is being typed — before a word inside it, before the title only), then how much the page is used — how often
 * and how lately it was opened, an address typed by hand weighing more than a link followed; a bookmark counts as a
 * recent opening. The sites themselves (`localhost:3000/`) come up from their pages when the typing is their start.
 */
export interface UrlSuggestion {
  url: string
  title: string
  bookmark: boolean
}

export const SUGGEST_LIMIT = 10
const DAY = 864e5
/** How much an opening this many days ago weighs (the newer, the more). */
const RECENCY: ReadonlyArray<readonly [days: number, weight: number]> = [
  [1, 100],
  [4, 80],
  [14, 60],
  [31, 40],
  [90, 20],
]
const OLD_WEIGHT = 10
/** An address typed by hand weighs this many openings by a link. */
const TYPED_FACTOR = 3
/** A bookmark: as if opened this lately. */
const BOOKMARK_POINTS = 60

/** How the words meet a page — the higher, the earlier in the list (0 — not at all). */
const MATCH = { start: 3, word: 2, inside: 1, none: 0 } as const

const recencyWeight = (at: number | undefined, now: number): number => {
  if (!at) return 0
  const days = (now - at) / DAY
  return RECENCY.find(([d]) => days < d)?.[1] ?? OLD_WEIGHT
}
/** How much a page is used: its openings and its typings, each by how lately. */
export function frecency(h: Pick<HistoryItem, 'count' | 'last' | 'typed' | 'typedAt'>, now: number): number {
  const opened = recencyWeight(h.last, now) * Math.log2(1 + Math.max(0, h.count))
  const typed = h.typed ? TYPED_FACTOR * recencyWeight(h.typedAt, now) * Math.log2(1 + h.typed) : 0
  return opened + typed
}

/** An address as one key: the same page however it was written (`http://a:1` and `http://a:1/`). */
export function urlKey(url: string): string {
  try {
    return new URL(url).href
  } catch {
    return url
  }
}
/** An address without its scheme and «www.» — what a person types. */
const bare = (url: string): string => url.replace(/^[a-z][\w+.-]*:\/\/(www\.)?/i, '').toLowerCase()
/** A word's start inside an address or a title (after a dot, a slash, a dash…, or a space). */
const atWordStart = (text: string, w: string): boolean => {
  let i = text.indexOf(w)
  while (i >= 0) {
    if (i === 0 || /[\s./:\-_?=&#@]/.test(text[i - 1])) return true
    i = text.indexOf(w, i + 1)
  }
  return false
}

/** How the typed text meets a page (`q` — lowercased, scheme taken off; `words` — its words). */
function matchOf(q: string, words: string[], url: string, title: string): number {
  const addr = bare(url)
  const t = title.toLowerCase()
  if (!words.every((w) => addr.includes(w) || t.includes(w))) return MATCH.none
  if (words.length === 1 && addr.startsWith(q)) return MATCH.start
  if (words.every((w) => atWordStart(addr, w) || atWordStart(t, w))) return MATCH.word
  return MATCH.inside
}

interface Candidate extends UrlSuggestion {
  match: number
  score: number
}

/** A site's own address of a page (its root), none — not a web page. */
function rootOf(url: string): string | undefined {
  try {
    const u = new URL(url)
    return /^https?:$/.test(u.protocol) ? `${u.origin}/` : undefined
  } catch {
    return undefined
  }
}

/** The pages bookmarked, flat (folders walked into). */
function flatBookmarks(list: Bookmark[], out: Array<{ url: string; title: string }> = []): Array<{ url: string; title: string }> {
  for (const b of list) {
    if (b.url) out.push({ url: b.url, title: b.title })
    if (b.children) flatBookmarks(b.children, out)
  }
  return out
}

/** The suggestions for what is typed (empty — the pages used most). */
export function rankSuggestions(text: string, bookmarks: Bookmark[], history: HistoryItem[], now: number, limit = SUGGEST_LIMIT): UrlSuggestion[] {
  const q = bare(text.trim())
  const words = q.split(/\s+/).filter(Boolean)
  const all = new Map<string, Candidate>()
  const add = (url: string, title: string, bookmark: boolean, score: number) => {
    const key = urlKey(url)
    const was = all.get(key)
    if (was) {
      was.bookmark ||= bookmark
      was.title ||= title
      was.score += score
      return
    }
    const match = words.length ? matchOf(q, words, url, title) : MATCH.inside
    if (match !== MATCH.none) all.set(key, { url, title, bookmark, match, score })
  }
  for (const h of history) add(h.url, h.title, false, frecency(h, now))
  for (const b of flatBookmarks(bookmarks)) add(b.url, b.title, true, BOOKMARK_POINTS)
  // the typing is a site's start (not yet its path): the site itself, used as much as all its pages
  if (words.length === 1 && !q.includes('/')) {
    const sites = new Map<string, number>()
    for (const c of all.values()) {
      const root = c.match === MATCH.start ? rootOf(c.url) : undefined
      if (root && bare(root).startsWith(q)) sites.set(root, (sites.get(root) ?? 0) + c.score)
    }
    for (const [root, score] of sites) {
      const own = all.get(root)
      if (own) own.score = Math.max(own.score, score)
      else all.set(root, { url: root, title: '', bookmark: false, match: MATCH.start, score })
    }
  }
  return [...all.values()]
    .sort((a, b) => b.match - a.match || b.score - a.score || a.url.length - b.url.length)
    .slice(0, limit)
    .map(({ url, title, bookmark }) => ({ url, title, bookmark }))
}

/** An address typed by hand remembered (its page's record — made when there is none yet). */
export function withTyped(history: HistoryItem[], url: string, now: number): HistoryItem[] {
  const key = urlKey(url)
  const i = history.findIndex((h) => urlKey(h.url) === key)
  if (i < 0) return [{ url: key, title: '', last: now, count: 0, typed: 1, typedAt: now }, ...history]
  const h = history[i]
  return history.map((x, j) => (j === i ? { ...h, typed: (h.typed ?? 0) + 1, typedAt: now } : x))
}
