import { chatLink, parseChatLink } from '../notebook/links'
import { moveProp, propMap, withProp, type PropValue } from '../notebook/noteProps'

/**
 * Chats and their documents, many to many and both ways: a note given to a chat holds the chat's link in its
 * properties (`chats`, a list, the first property) — the chat's documents are the notes whose `chats` name it. Taken
 * away on either side (in the chat's menu, or the link deleted in the note's properties) — the link is gone for both.
 */

/** What an agent does with its chat's documents (`chat_doc`): gives one, takes one away, takes all away. */
export const CHAT_DOC_ACTIONS = ['add', 'remove', 'clear'] as const
export type ChatDocAction = (typeof CHAT_DOC_ACTIONS)[number]

/** The property a note names its chats in. */
export const CHAT_DOCS_PROP = 'chats'

/** A link written by the app before (`Чат: [title](qvarch://chat/<id>)`, a line of the text) — moved into the property. */
const OLD_LINE = /^Чат: \[[^\]\n]*\]\((qvarch:\/\/chat\/[\w-]{4,64})\/?\)\s*$/

/** A list item's chat: `[title](qvarch://chat/<id>)` or the address bare (none — not a chat's link). */
export function chatOfItem(item: string): string | undefined {
  const t = item.trim()
  const md = /^\[[^\]]*\]\(([^)\s]+)\)$/.exec(t)
  return parseChatLink(md ? md[1] : t)
}

/** The chats a note's properties name (each once). */
export function chatsOfProps(props: Record<string, PropValue> | undefined): string[] {
  const v = props?.[CHAT_DOCS_PROP]
  const items = Array.isArray(v) ? v : typeof v === 'string' && v ? [v] : []
  return [...new Set(items.map(chatOfItem).filter((x): x is string => !!x))]
}

/** The note's text without the app's old link line of a chat (and the blank line before it). */
function withoutOldLine(text: string, room: string): string {
  const lines = text.split('\n')
  const at = lines.findIndex((l) => parseChatLink(OLD_LINE.exec(l)?.[1] ?? '') === room)
  if (at < 0) return text
  const from = at > 0 && !lines[at - 1].trim() ? at - 1 : at
  lines.splice(from, at - from + 1)
  return lines.join('\n')
}

const itemsOf = (text: string): string[] => {
  const v = propMap(text)[CHAT_DOCS_PROP]
  return Array.isArray(v) ? v : typeof v === 'string' && v ? [v] : []
}

/** The note given to a chat: its link in `chats` (made the first property when new); there already — as it is. */
export function withChatDoc(text: string, room: { id: string; title: string }): string {
  const base = withoutOldLine(text, room.id)
  const items = itemsOf(base)
  if (items.some((i) => chatOfItem(i) === room.id)) return base
  const fresh = !Object.hasOwn(propMap(base), CHAT_DOCS_PROP)
  const next = withProp(base, CHAT_DOCS_PROP, [...items, chatLink(room.id, room.title)])
  return fresh ? moveProp(next, CHAT_DOCS_PROP, 0) : next
}

/** The title a list item gives its chat (`[title](…)`; the address bare — none). */
const titleOfItem = (item: string): string | undefined => /^\[([^\]]*)\]\(/.exec(item.trim())?.[1]

/** The chats a note's properties name under a title other than `titleOf` gives now (renamed since). */
export function staleChatTitles(props: Record<string, PropValue> | undefined, titleOf: (room: string) => string | undefined): string[] {
  const v = props?.[CHAT_DOCS_PROP]
  const items = Array.isArray(v) ? v : typeof v === 'string' && v ? [v] : []
  return items.flatMap((i) => {
    const room = chatOfItem(i)
    const now = room ? titleOf(room) : undefined
    return room && now && chatLink(room, now) !== i.trim() && titleOfItem(i) !== undefined ? [room] : []
  })
}

/** The note's link to a chat under the chat's title now (not there, or the same — the text as it is). */
export function withChatTitle(text: string, room: { id: string; title: string }): string {
  const items = itemsOf(text)
  const fresh = chatLink(room.id, room.title)
  if (!items.some((i) => chatOfItem(i) === room.id && i.trim() !== fresh)) return text
  return withProp(text, CHAT_DOCS_PROP, items.map((i) => (chatOfItem(i) === room.id ? fresh : i)))
}

/**
 * A list item from what was typed in a list of links: a link as it is; a chat's address or one's chat's title — the
 * chat's link; a web address — its link; anything else — the text.
 */
export function linkItemFrom(typed: string, rooms: ReadonlyArray<{ id: string; title: string }>): string | undefined {
  const t = typed.trim()
  if (!t) return undefined
  if (/^\[[^\]]*\]\([^)\s]+\)$/.test(t)) return t
  const id = parseChatLink(t)
  if (id) return chatLink(id, rooms.find((r) => r.id === id)?.title ?? 'чат')
  const room = rooms.find((r) => r.title.trim() === t)
  if (room) return chatLink(room.id, room.title)
  return /^https?:\/\/\S+$/i.test(t) ? `[${t}](${t})` : t
}

/** The note taken from a chat: its link out of `chats` (none left — the property goes; no property left — the front matter). */
export function withoutChatDoc(text: string, room: string): string {
  const base = withoutOldLine(text, room)
  const items = itemsOf(base)
  const left = items.filter((i) => chatOfItem(i) !== room)
  if (left.length === items.length) return base
  return withProp(base, CHAT_DOCS_PROP, left.length ? left : undefined)
}

/** Each chat's documents, from the notes' properties (a note — `[path, its properties]`), in the notes' order. */
export function chatDocIndex(notes: Iterable<readonly [string, Record<string, PropValue> | undefined]>): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const [path, props] of notes) for (const room of chatsOfProps(props)) out.set(room, [...(out.get(room) ?? []), path])
  return out
}
