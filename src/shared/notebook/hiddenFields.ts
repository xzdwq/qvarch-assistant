/**
 * Hidden fields of a block's value (`hide` — all of it, `hide=password,body.token,*.email` — some): the AI reads the
 * value's shape (its keys) but never what is hidden; the screen shows it masked until clicked.
 *
 * A pattern is matched against a field's path, array indices left out (`rows[3].email` is `rows.email`), case
 * ignored: a word alone — that field at any depth (`email`); with dots — from the value's root (`body.access_token`),
 * `*` — any one field. A field hidden hides all under it.
 */

import { maskHiddenColumns, restoreHiddenColumns } from './hiddenColumns'

/** What the AI reads in place of a hidden value. */
export const HIDDEN_FOR_MODEL = '‹скрыто›'
/** What the screen shows in place of a hidden value (a fixed length: its own length not told). */
export const HIDDEN_ON_SCREEN = '••••••'
/** A hidden text shorter than this is not looked for in other texts (it would match everywhere). */
export const SECRET_MIN_LENGTH = 4

/** `hide=a, b.c` → its patterns (an empty list — the whole value). */
export function parseHide(v: string): string[] {
  const out = v
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[^\s.]+(\.[^\s.]+)*$/.test(s))
  return out.includes('*') ? [] : out
}
/** The info line's word for the patterns. */
export const hideMd = (patterns: readonly string[]): string => (patterns.length ? `hide=${patterns.join(',')}` : 'hide')

/** A field's path (array indices left out) is hidden by the patterns. */
export function isHiddenPath(fields: readonly string[], patterns: readonly string[]): boolean {
  if (!patterns.length) return true
  const low = fields.map((f) => f.toLowerCase())
  return patterns.some((p) => {
    const segs = p.toLowerCase().split('.')
    if (segs.length === 1) return low.includes(segs[0])
    return segs.length <= low.length && segs.every((s, i) => s === '*' || s === low[i])
  })
}
/** The patterns for a field of the value (`body.token` → `token` under `body`; a word alone stays as it is). */
export function patternsUnder(patterns: readonly string[], field: string): string[] | 'all' {
  if (!patterns.length) return 'all'
  const f = field.toLowerCase()
  const out: string[] = []
  for (const p of patterns) {
    const segs = p.split('.')
    if (segs.length === 1) {
      if (segs[0].toLowerCase() === f) return 'all'
      out.push(p)
    } else if (segs[0] === '*' || segs[0].toLowerCase() === f) {
      if (segs.length === 1) return 'all'
      out.push(segs.slice(1).join('.'))
    }
  }
  return out
}

/** A text that is JSON (an answer's body) as its value, else none. */
function jsonOf(s: string): { value: unknown; pretty: boolean } | undefined {
  const t = s.trim()
  if (!/^[[{]/.test(t)) return undefined
  try {
    return { value: JSON.parse(t), pretty: t.includes('\n') }
  } catch {
    return undefined
  }
}
/** An object or an array (unlike `isRecord`: an array's items are walked by their indexes as keys). */
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object'

/** Every value under it masked (the keys kept; null stays — it tells nothing). */
function maskAll(v: unknown, mark: string): unknown {
  if (v === null || v === undefined) return v
  if (Array.isArray(v)) return v.map((x) => maskAll(x, mark))
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, maskAll(x, mark)]))
  return mark
}
/** The value with its hidden fields masked (a JSON text inside — an answer's body — masked within). */
export function maskValue(v: unknown, patterns: readonly string[], mark = HIDDEN_FOR_MODEL, fields: readonly string[] = []): unknown {
  if (isHiddenPath(fields, patterns)) {
    const j = typeof v === 'string' ? jsonOf(v) : undefined
    return j ? JSON.stringify(maskAll(j.value, mark), null, j.pretty ? 2 : undefined) : maskAll(v, mark)
  }
  if (Array.isArray(v)) return v.map((x) => maskValue(x, patterns, mark, fields))
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, maskValue(x, patterns, mark, [...fields, k])]))
  if (typeof v === 'string') {
    const j = jsonOf(v)
    if (j) return JSON.stringify(maskValue(j.value, patterns, mark, fields), null, j.pretty ? 2 : undefined)
  }
  return v
}

/**
 * A value for the screen: its hidden values masked, but the ones revealed (by their place, `list.0.email`); a JSON
 * text inside shown as its value. `hidden` — the masked places in the order they are shown (the n-th mask clicked).
 */
export function maskForScreen(v: unknown, patterns: readonly string[], revealed: ReadonlySet<string>): { value: unknown; hidden: string[] } {
  const hidden: string[] = []
  const walk = (x: unknown, fields: string[], at: string[], under: boolean): unknown => {
    const here = under || isHiddenPath(fields, patterns)
    if (Array.isArray(x)) return x.map((y, i) => walk(y, fields, [...at, String(i)], here))
    if (isObj(x)) return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, walk(y, [...fields, k], [...at, k], here)]))
    const j = typeof x === 'string' ? jsonOf(x) : undefined
    if (j) return walk(j.value, fields, at, here)
    if (!here || x === null || x === undefined) return x
    const place = at.join('.')
    if (revealed.has(place)) return x
    hidden.push(place)
    return HIDDEN_ON_SCREEN
  }
  return { value: walk(v, [], [], false), hidden }
}

/**
 * A value's fields as `hide=` takes them (indices left out; a JSON text inside — its fields): every path from the
 * root and every field's name alone, the names first — offered when the fields to hide are picked.
 */
export function fieldPaths(v: unknown, max = 300): string[] {
  const paths = new Set<string>()
  const names = new Set<string>()
  const walk = (x: unknown, at: string[], depth: number): void => {
    if (paths.size >= max || depth > 8) return
    if (Array.isArray(x)) return x.slice(0, 50).forEach((y) => walk(y, at, depth + 1))
    const j = typeof x === 'string' ? jsonOf(x) : undefined
    if (j) return walk(j.value, at, depth + 1)
    if (!isObj(x)) return
    for (const [k, y] of Object.entries(x)) {
      if (!/^[^\s.,]+$/.test(k)) continue
      names.add(k)
      paths.add([...at, k].join('.'))
      walk(y, [...at, k], depth + 1)
    }
  }
  walk(v, [], 0)
  return [...names, ...[...paths].filter((p) => p.includes('.'))]
}

/** The hidden texts of a value (to be looked for in other texts: a template filled with them, a request sent). */
export function hiddenLeaves(v: unknown, patterns: readonly string[], fields: readonly string[] = [], hidden = false, into: string[] = []): string[] {
  const here = hidden || isHiddenPath(fields, patterns)
  if (Array.isArray(v)) for (const x of v) hiddenLeaves(x, patterns, fields, here, into)
  else if (isObj(v)) for (const [k, x] of Object.entries(v)) hiddenLeaves(x, patterns, [...fields, k], here, into)
  else if (typeof v === 'string') {
    const j = jsonOf(v)
    if (j) hiddenLeaves(j.value, patterns, fields, here, into)
    else if (here) into.push(v, ...v.split('\n').map((l) => l.trim()))
  } else if (here && typeof v === 'number') into.push(String(v))
  return into
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The hidden texts of the notes, found and masked in any text going to the AI: a value copied, filled into a
 * template, sent in a request. Kept in memory only.
 */
export class SecretMask {
  private readonly re?: RegExp
  readonly size: number
  constructor(
    secrets: Iterable<string>,
    private readonly mark = HIDDEN_FOR_MODEL,
  ) {
    const all = new Set<string>()
    for (const s of secrets) {
      // (a short one — a digit, «true» — would mask everything; a number alone — any count)
      if (s.length < SECRET_MIN_LENGTH || /^\d{1,5}$/.test(s)) continue
      all.add(s)
      // (as it is written inside a JSON text)
      const esc = JSON.stringify(s).slice(1, -1)
      if (esc !== s) all.add(esc)
    }
    this.size = all.size
    if (all.size) this.re = new RegExp([...all].sort((a, b) => b.length - a.length).map(escapeRe).join('|'), 'g')
  }
  /** A text with every hidden text in it masked (`mark` — another mask: the screen's). */
  text(s: string, mark = this.mark): string {
    return this.re && s ? s.replace(this.re, mark) : s
  }
  /** A value with every text in it masked (its keys too). */
  value<T>(v: T): T {
    if (!this.re) return v
    const walk = (x: unknown): unknown =>
      typeof x === 'string' ? this.text(x) : Array.isArray(x) ? x.map(walk) : isObj(x) ? Object.fromEntries(Object.entries(x).map(([k, y]) => [this.text(k), walk(y)])) : x
    return walk(v) as T
  }
}

/** A fenced block of a note's text with `hide` in its info line. */
interface HiddenFence {
  lang: string
  patterns: string[]
  /** Its body's place in the text. */
  from: number
  to: number
  body: string
}
/** The note's fenced blocks that hide something. */
function hiddenFences(text: string): HiddenFence[] {
  const out: HiddenFence[] = []
  const re = /^(`{3,}|~{3,})([^\n]*)\n/gm
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const fence = m[1]
    const from = m.index + m[0].length
    const close = new RegExp(`^${escapeRe(fence[0])}{${fence.length},}[ \\t]*$`, 'm')
    const rest = text.slice(from)
    const c = close.exec(rest)
    const to = c ? from + c.index : text.length
    re.lastIndex = c ? from + c.index + c[0].length : text.length
    const words = m[2].trim().split(/\s+/)
    const hide = words.find((w) => w === 'hide' || w.startsWith('hide='))
    if (!hide) continue
    out.push({ lang: (words[0] ?? '').toLowerCase(), patterns: hide === 'hide' ? [] : parseHide(hide.slice(5)), from, to, body: text.slice(from, to) })
  }
  return out
}
/** A data block's body as the AI reads it: JSON — its hidden fields masked; YAML — `key: value` lines by their key. */
function maskedBody(f: HiddenFence, mark: string): string {
  const j = jsonOf(f.body)
  if (j) return `${JSON.stringify(maskValue(j.value, f.patterns, mark), null, 2)}\n`
  return f.body.replace(/^(\s*(?:-\s+)?["']?([^\s"':#]+)["']?\s*:[ \t]*)(\S.*)$/gm, (line, head: string, key: string) => (isHiddenPath([key], f.patterns.map((p) => p.split('.').pop()!)) ? `${head}${mark}` : line))
}
/** Kinds whose body is its value (a data block): the rest hide what their run gives, not what they say. */
const VALUE_BODY_LANGS = new Set(['json', 'yaml', 'yml'])

/** A note's text as the AI reads it: the hidden fields of its data blocks and its tables' hidden columns masked. */
export function maskNoteText(text: string, mark = HIDDEN_FOR_MODEL): string {
  return maskHiddenColumns(maskDataBlocks(text, mark), mark)
}
function maskDataBlocks(text: string, mark: string): string {
  const fences = hiddenFences(text).filter((f) => VALUE_BODY_LANGS.has(f.lang))
  let out = ''
  let at = 0
  for (const f of fences) {
    out += text.slice(at, f.from) + maskedBody(f, mark)
    at = f.to
  }
  return out + text.slice(at)
}
/**
 * A note written back by the AI over what it read masked: a hidden block it left as it read it gets its real body
 * back (a block it changed keeps the change); a table's hidden cells — each its own.
 */
export function restoreHidden(before: string, after: string, mark = HIDDEN_FOR_MODEL): string {
  return restoreHiddenColumns(before, restoreDataBlocks(before, after, mark), mark)
}
function restoreDataBlocks(before: string, after: string, mark: string): string {
  const real = new Map<string, string>()
  for (const f of hiddenFences(before)) if (VALUE_BODY_LANGS.has(f.lang)) real.set(maskedBody(f, mark), f.body)
  if (!real.size) return after
  let out = ''
  let at = 0
  for (const f of hiddenFences(after)) {
    const body = real.get(f.body) ?? real.get(`${f.body.replace(/\n?$/, '')}\n`)
    if (body === undefined) continue
    out += after.slice(at, f.from) + body
    at = f.to
  }
  return out + after.slice(at)
}
