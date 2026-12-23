import type { LinkKind } from '../../shared/notebook/links'

/**
 * A source of the app's links to pick from (a list's «+»): one kind of thing the app links to — its group in the
 * picker. A module: `linkSources/<id>/source.ts` gives `source` (what it is), `view.ts` beside it gives `view`
 * (how it finds its things — the window's stores). Its id is its folder's name.
 */
export interface LinkSource {
  /** The group's title in the picker. */
  title: string
  icon: string
  /** Its place among the groups (smaller — higher). */
  order: number
  /** The kind of link it gives: how an AI writes such a link is told by that kind (LINK_GUIDE). */
  link: LinkKind
}

/** One thing to link to: shown by its label (and a hint), put into the list as `item` (its link written out). */
export interface LinkPick {
  label: string
  detail?: string
  item: string
}

/** How a source finds its things: those a query names (the first ones — an empty query), at most `limit`. */
export interface LinkSourceView {
  find(query: string, limit: number): LinkPick[] | Promise<LinkPick[]>
}

/** Words of a query, lower case: a thing matches when its text has every one. */
export const queryWords = (q: string): string[] => q.toLowerCase().split(/\s+/).filter(Boolean)
export const hasWords = (text: string, words: readonly string[]): boolean => {
  const t = text.toLowerCase()
  return words.every((w) => t.includes(w))
}
