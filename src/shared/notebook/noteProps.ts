import { dayKey } from '../timeline'
import { frontRange, MARK_LINE } from './noteEmbed'

/**
 * A note's properties: the front matter (YAML between `---` lines at its start, as Obsidian writes it) read as flat
 * `key: value` pairs — a word, a number, yes/no, a date, a list (`[a, b]` or `- a` lines under the key). What is
 * not flat (a nested map) is kept as its text. A property's type is its value's: no list of names to keep.
 * Written back line by line: the other lines (comments, order) stay as they were.
 */

export type PropValue = string | number | boolean | string[]
export const PROP_TYPES = ['text', 'number', 'check', 'date', 'list'] as const
export type PropType = (typeof PROP_TYPES)[number]
/** Each type in the properties' panel: its name and icon. */
export const PROP_TYPE_INFO: Record<PropType, { title: string; icon: string }> = {
  text: { title: 'Текст', icon: 'pilcrow' },
  number: { title: 'Число', icon: 'binary' },
  check: { title: 'Да / нет', icon: 'checkSquare' },
  date: { title: 'Дата', icon: 'calendar' },
  list: { title: 'Список', icon: 'list' },
}

export interface NoteProp {
  key: string
  value: PropValue
  type: PropType
}

const KEY_LINE = /^([\p{L}\p{N}_][\p{L}\p{N}_ .-]*?)\s*:(?:\s+(.*)|\s*)$/u
const ITEM_LINE = /^\s*-\s+(.*)$/
/** A date (`YYYY-MM-DD`), with its time or not (`YYYY-MM-DD HH:mm`). */
export const DATE_VALUE = /^\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2})?$/
const NUMBER_VALUE = /^-?\d+(?:\.\d+)?$/

/** A value's type, as the editor shows it. */
export function propTypeOf(v: PropValue): PropType {
  if (Array.isArray(v)) return 'list'
  if (typeof v === 'boolean') return 'check'
  if (typeof v === 'number') return 'number'
  return DATE_VALUE.test(v) ? 'date' : 'text'
}

const unquote = (s: string): string => {
  const t = s.trim()
  if (t.length >= 2 && ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")))) return t.slice(1, -1).replace(/\\"/g, '"')
  // (a comment after the value)
  return t.replace(/\s+#.*$/, '')
}
/** One written scalar as its value: yes/no, a number, else the text. */
function scalar(raw: string): PropValue {
  const t = raw.trim()
  const quoted = /^["']/.test(t)
  const s = unquote(t)
  if (quoted) return s
  if (/^(true|yes)$/i.test(s)) return true
  if (/^(false|no)$/i.test(s)) return false
  if (NUMBER_VALUE.test(s) && !/^0\d/.test(s)) return Number(s)
  return s
}
/** `[a, "b, c"]` — its items. */
function inlineList(raw: string): string[] {
  const body = raw.trim().slice(1, -1)
  return [...body.matchAll(/\s*("[^"]*"|'[^']*'|[^,]+)/g)].map((m) => unquote(m[1])).filter((x) => x !== '')
}

/** Where each property is written: its first line and the one after its last (0-based, in the note). */
interface PropSpan {
  key: string
  from: number
  to: number
}
function spans(lines: readonly string[], front: { from: number; to: number }): PropSpan[] {
  const out: PropSpan[] = []
  const end = front.to
  for (let i = front.from + 1; i < end - 1; i++) {
    const m = KEY_LINE.exec(lines[i])
    if (!m) continue
    let j = i + 1
    while (j < end - 1 && (/^\s+\S/.test(lines[j]) || ITEM_LINE.test(lines[j]))) j++
    out.push({ key: m[1], from: i, to: j })
    i = j - 1
  }
  return out
}

/** A note's properties, in their order (none — no front matter). */
export function propsOf(text: string): NoteProp[] {
  const front = frontRange(text)
  if (!front) return []
  const lines = text.split('\n')
  return spans(lines, front).map(({ key, from, to }) => {
    const raw = KEY_LINE.exec(lines[from])![2]?.trim() ?? ''
    const rest = lines.slice(from + 1, to)
    let value: PropValue
    if (raw.startsWith('[') && raw.endsWith(']')) value = inlineList(raw)
    else if (!raw && rest.length && rest.every((l) => ITEM_LINE.test(l))) value = rest.map((l) => unquote(ITEM_LINE.exec(l)![1]))
    else if (!raw && rest.length) value = rest.map((l) => l.replace(/^\s{2}/, '')).join('\n')
    else value = raw ? scalar(raw) : ''
    return { key, value, type: propTypeOf(value) }
  })
}
/** A note's properties by key (the first of a key written twice). */
export function propMap(text: string): Record<string, PropValue> {
  const out: Record<string, PropValue> = {}
  for (const p of propsOf(text)) if (!Object.hasOwn(out, p.key)) out[p.key] = p.value
  return out
}

/** A text written so YAML reads it back as that text (quoted when it would read as something else). */
function yamlText(s: string): string {
  const plain = s !== '' && !/^[\s\-?:,[\]{}#&*!|>'"%@`]|:\s|\s#|\s$|^(true|false|yes|no|null|~)$/i.test(s) && !NUMBER_VALUE.test(s) && !s.includes('\n')
  return plain ? s : `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`
}
/** A property's lines. */
export function propLines(key: string, value: PropValue): string[] {
  if (Array.isArray(value)) return value.length ? [`${key}:`, ...value.map((v) => `  - ${yamlText(v)}`)] : [`${key}: []`]
  if (typeof value === 'boolean' || typeof value === 'number') return [`${key}: ${value}`]
  return [value === '' ? `${key}:` : `${key}: ${DATE_VALUE.test(value) ? value : yamlText(value)}`]
}

/**
 * The note with a property set (its lines in place of the old ones; a new one — after the others; no front matter —
 * one made at the start) or, with no value, taken away (no property left — the front matter goes too).
 */
export function withProp(text: string, key: string, value: PropValue | undefined): string {
  const k = key.trim()
  if (!k || !KEY_LINE.test(`${k}:`)) return text
  const lines = text.split('\n')
  const front = frontRange(text)
  if (!front) {
    if (value === undefined) return text
    // (after the app's marks: a shared note's stays its first line)
    let at = 0
    while (at < lines.length && MARK_LINE.test(lines[at])) at++
    const head = ['---', ...propLines(k, value), '---']
    return (text ? [...lines.slice(0, at), ...head, ...lines.slice(at)] : head).join('\n')
  }
  const at = spans(lines, front).find((s) => s.key === k)
  const put = value === undefined ? [] : propLines(k, value)
  if (at) lines.splice(at.from, at.to - at.from, ...put)
  else lines.splice(front.to - 1, 0, ...put)
  // nothing left between the `---` lines: no front matter
  const now = frontRange(lines.join('\n'))
  if (value === undefined && now && now.to - now.from === 2) lines.splice(now.from, 2)
  return lines.join('\n')
}

/** The note with front matter (an empty one made after the app's marks; one there — as is). */
export function withFrontMatter(text: string): string {
  if (frontRange(text)) return text
  const lines = text.split('\n')
  let at = 0
  while (at < lines.length && MARK_LINE.test(lines[at])) at++
  return [...lines.slice(0, at), '---', '---', ...lines.slice(at)].join('\n')
}

/** A property renamed (its value kept, its place too); a name taken — as it was. */
export function renameProp(text: string, from: string, to: string): string {
  const props = propMap(text)
  const k = to.trim()
  if (!Object.hasOwn(props, from) || !k || from === k || Object.hasOwn(props, k) || !KEY_LINE.test(`${k}:`)) return text
  const lines = text.split('\n')
  const at = spans(lines, frontRange(text)!).find((s) => s.key === from)!
  lines.splice(at.from, at.to - at.from, ...propLines(k, props[from]))
  return lines.join('\n')
}

/**
 * The note with a property moved to place `to` among the properties (0 — the first; past the last — the last): its
 * lines go whole, as written (a list's items with it); the lines that are no property (a comment) stay where they are.
 */
export function moveProp(text: string, key: string, to: number): string {
  const front = frontRange(text)
  if (!front) return text
  const lines = text.split('\n')
  const all = spans(lines, front)
  const from = all.findIndex((s) => s.key === key)
  const at = Math.max(0, Math.min(all.length - 1, Math.floor(to)))
  if (from < 0 || at === from) return text
  const moved = all[from]
  const others = all.filter((_, i) => i !== from)
  // before the one that is at its new place now, or after the last of them
  let put = others[at]?.from ?? others[others.length - 1].to
  const block = lines.splice(moved.from, moved.to - moved.from)
  if (put > moved.from) put -= block.length
  lines.splice(put, 0, ...block)
  return lines.join('\n')
}

/** A list item that is a Markdown link (`[label](url)`): its label and address (none — not a link). */
export function propLinkOf(item: string): { label: string; url: string } | undefined {
  const m = /^\[([^\]]*)\]\(([^)\s]+)\)$/.exec(item.trim())
  return m ? { label: m[1].trim() || m[2], url: m[2] } : undefined
}
/** A list of links only (shown as links, each taken away by its own cross). */
export const isLinkList = (v: PropValue): v is string[] => Array.isArray(v) && v.length > 0 && v.every((x) => !!propLinkOf(x))

/** A value shown as text (a list — comma separated, yes/no in words). */
export function propText(v: PropValue): string {
  if (Array.isArray(v)) return v.join(', ')
  if (typeof v === 'boolean') return v ? 'да' : 'нет'
  return String(v)
}
/** A typed value read as the type asks (a list — by commas; a number not a number — the text). */
export function propFromText(type: PropType, s: string): PropValue {
  const t = s.trim()
  switch (type) {
    case 'list':
      return t ? t.split(',').map((x) => x.trim()).filter(Boolean) : []
    case 'check':
      return /^(да|true|yes|1)$/i.test(t)
    case 'number':
      return NUMBER_VALUE.test(t) ? Number(t) : t
    case 'date':
    case 'text':
      return t
  }
}
/** A value of another type, made from the one it had (a type picked in the editor). */
export const propAs = (type: PropType, v: PropValue): PropValue => (type === 'date' && !DATE_VALUE.test(propText(v)) ? dayKey(Date.now()) : propFromText(type, propText(v)))
