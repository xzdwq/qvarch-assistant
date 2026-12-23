import { propLinkOf, propText, type PropValue } from './noteProps'

/**
 * A list's items (a property's, a collection's cell): each one a text or one link — a Markdown link `[label](url)`,
 * a wiki link `[[Note|label]]`, an address bare (`https://…`, `qvarch://…`). An item is never split by commas: one
 * typed item is one item; a pasted text gives an item per line.
 */

/** Where an item's link leads: an address (opened as the app opens links) or a note of the notebook. */
export type ListItemTarget = { url: string } | { wiki: string }
export interface ListItemLink {
  label: string
  to: ListItemTarget
}

const WIKI_ITEM = /^\[\[([^\]\n]+)\]\]$/
const BARE_URL = /^(?:https?|qvarch):\/\/\S+$/i

/** An item's link, when the whole item is one (none — a text). */
export function listItemLink(item: string): ListItemLink | undefined {
  const t = item.trim()
  const md = propLinkOf(t)
  if (md) return { label: md.label, to: { url: md.url } }
  const wiki = WIKI_ITEM.exec(t)
  if (wiki) {
    const [target, alias] = wiki[1].split('|')
    const name = target.split('#')[0].split('/').pop()?.trim() || target.trim()
    return target.trim() ? { label: alias?.trim() || name, to: { wiki: target.trim() } } : undefined
  }
  return BARE_URL.test(t) ? { label: t, to: { url: t } } : undefined
}

/** An item as words (a link — its label). */
export const listItemLabel = (item: string): string => listItemLink(item)?.label ?? item
/** A property's value as words to read (a list's links — their labels, comma separated). */
export const propLabel = (v: PropValue): string => propText(Array.isArray(v) ? v.map(listItemLabel) : v)

/** The items a typed or pasted text gives: a line each, trimmed, the empty ones dropped. */
export const listItemsFromText = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)

/** The list with the items added at its end (those it has already, or the same twice — once). */
export function withListItems(list: readonly string[], add: readonly string[]): string[] {
  const out = [...list]
  for (const item of add) if (item && !out.includes(item)) out.push(item)
  return out
}
