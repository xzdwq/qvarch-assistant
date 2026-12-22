import { dirUrl, parseDirLink } from '../notebook/links'
import { moveProp, propMap, propsOf, withProp, type PropValue } from '../notebook/noteProps'
import { CHAT_DOCS_PROP, chatOfItem } from './chatDoc'
import { cleanPlace, placeName } from './places'

/**
 * What binds a note to its chats, in the note's properties: `chats` — the chats' links (shared/agent/chatDoc), `dirs` —
 * the links of the chats' folders of the computer (their places). Written by the app, never by asking the AI: only
 * added to (a value there stays, the same folder written any way is not added twice), and kept when the note's whole
 * text is written anew (an AI's `note_write` that left them out).
 */

/** The property a note names its folders of the computer in. */
export const DIRS_PROP = 'dirs'

/** A folder's link as a list item: `[name](qvarch://dir/…)`. */
export const dirLink = (path: string): string => `[${placeName(path).replace(/[[\]\n]/g, ' ').trim() || 'папка'}](${dirUrl(cleanPlace(path))})`

/** An absolute path written as it is: a drive's, a network one, a Unix one. */
const ABS_PATH = /^(?:[A-Za-z]:[\\/]|\\\\|\/)/
/** A list item's folder: a folder's link (`[name](qvarch://dir/…)` or bare) or a path written as is (none — not a folder). */
export function dirOfItem(item: string): string | undefined {
  const t = item.trim()
  const md = /^\[[^\]]*\]\(([^)\s]+)\)$/.exec(t)
  const linked = parseDirLink(md ? md[1] : t)
  if (linked) return cleanPlace(linked)
  return !md && ABS_PATH.test(t) ? cleanPlace(t) : undefined
}
/** One folder however written: its separators one way, its case ignored (as the places compare them). */
const dirKey = (path: string): string => cleanPlace(path).replace(/\//g, '\\').toLowerCase()

/**
 * A property's items as a list may be added to: a list, one line of text (its one item), nothing yet; a value of
 * another kind (a number, yes/no, a nested map) — none: it is the person's and is left as it is.
 */
function listOf(props: Record<string, PropValue>, key: string): string[] | undefined {
  if (!Object.hasOwn(props, key)) return []
  const v = props[key]
  if (Array.isArray(v)) return v
  if (v === '') return []
  return typeof v === 'string' && !v.includes('\n') ? [v] : undefined
}

/** The folders a note's properties name (each once). */
export function dirsOfProps(props: Record<string, PropValue> | undefined): string[] {
  const items = props ? (listOf(props, DIRS_PROP) ?? []) : []
  const out = new Map<string, string>()
  for (const d of items.map(dirOfItem)) if (d && !out.has(dirKey(d))) out.set(dirKey(d), d)
  return [...out.values()]
}

/** Each binding property: what an item is bound to (none — a plain item), where it goes when made anew. */
const BOUND: ReadonlyArray<{ key: string; idOf: (item: string) => string | undefined; placeOf: (keys: readonly string[]) => number }> = [
  { key: CHAT_DOCS_PROP, idOf: chatOfItem, placeOf: () => 0 },
  {
    key: DIRS_PROP,
    idOf: (i) => {
      const d = dirOfItem(i)
      return d ? dirKey(d) : undefined
    },
    // (right after the chats: what the note works with, together)
    placeOf: (keys) => keys.indexOf(CHAT_DOCS_PROP) + 1,
  },
]
const boundOf = (key: string) => BOUND.find((b) => b.key === key)!

/** The note with items put at the end of a binding property (those bound to what is there already — not again). */
function withItems(text: string, key: string, items: readonly string[]): string {
  const props = propMap(text)
  const now = listOf(props, key)
  if (!now) return text
  const b = boundOf(key)
  const have = new Set(now.map(b.idOf).filter((x): x is string => !!x))
  const add: string[] = []
  for (const item of items) {
    const id = b.idOf(item)
    if (!id || have.has(id)) continue
    have.add(id)
    add.push(item)
  }
  if (!add.length) return text
  const fresh = !Object.hasOwn(props, key)
  const next = withProp(text, key, [...now, ...add])
  return fresh ? moveProp(next, key, b.placeOf(propsOf(next).map((p) => p.key))) : next
}

/** The note with the chat's folders of the computer in `dirs` (a link each; a folder there already — as it is). */
export const withDocDirs = (text: string, dirs: readonly string[]): string => withItems(text, DIRS_PROP, dirs.filter((d) => cleanPlace(d)).map(dirLink))

/**
 * A note's whole text written anew, its bindings kept: the chats and folders the text had before and the new one
 * leaves out — put back (the person's plain items are the writer's to keep or drop).
 */
export function withBindingsOf(before: string, after: string): string {
  const old = propMap(before)
  let text = after
  for (const { key, idOf } of BOUND) {
    const items = (listOf(old, key) ?? []).filter((i) => !!idOf(i))
    if (items.length) text = withItems(text, key, items)
  }
  return text
}
