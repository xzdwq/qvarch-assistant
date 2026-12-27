import { jsonWriter } from '../../shared/jsonTemplate'

/**
 * The note's context values: paths into them ({{ login.body.items[0].id }}), templates filled from them, and
 * values shown in a few words.
 */

/** Values by name (what templates, code and queries see). */
export type Values = Record<string, unknown>

/** What a path's step found: the value there (none — no such field / item: the path is wrong for this value). */
type Took = { found: true; value: unknown } | { found: false }
const NOT_THERE: Took = { found: false }
/** An object's own field (an array's item by its index too), when it has one — null and undefined it holds are there. */
const fieldOf = (v: unknown, k: string): Took => (v && typeof v === 'object' && Object.prototype.hasOwnProperty.call(v, k) ? { found: true, value: (v as Values)[k] } : NOT_THERE)
/** The steps a path is made of, tried in order: how each one reads and what it takes from the value. */
const PATH_STEPS: ReadonlyArray<{ re: RegExp; take: (v: unknown, m: RegExpExecArray) => Took }> = [
  // .key (.length of an array / a text too)
  { re: /^\.([A-Za-z_$][\w$]*)/, take: (v, m) => (m[1] === 'length' && (Array.isArray(v) || typeof v === 'string') ? { found: true, value: v.length } : fieldOf(v, m[1])) },
  // [0]
  { re: /^\[\s*(\d+)\s*\]/, take: (v, m) => fieldOf(v, m[1]) },
  // ["key"] / ['key']
  { re: /^\[\s*(["'])(.*?)\1\s*\]/, take: (v, m) => fieldOf(v, m[2]) },
]
/** The path step at the start of `rest` (the first kind that reads there). */
function nextStep(rest: string): { hit: RegExpExecArray; take: (v: unknown, m: RegExpExecArray) => Took } | undefined {
  for (const s of PATH_STEPS) {
    const hit = s.re.exec(rest)
    if (hit) return { hit, take: s.take }
  }
  return undefined
}

/**
 * Follows a path into the values: login.body.items[0].id, items.length, h["content-type"]. A field or an item the
 * value does not have is no value (not an empty one): `broken` — the value named is there, the path into it is wrong
 * (where it stopped, what it has there).
 */
export function resolvePath(ctx: Values, path: string): { ok: boolean; value?: unknown; broken?: string } {
  const p = path.trim()
  const m = /^([A-Za-z_$][\w$]*)/.exec(p)
  if (!m || !(m[1] in ctx)) return { ok: false }
  let v: unknown = ctx[m[1]]
  let rest = p.slice(m[1].length)
  while (rest) {
    const step = nextStep(rest)
    if (!step) return { ok: false }
    const took = step.take(v, step.hit)
    if (!took.found) return { ok: false, broken: brokenAt(p.slice(0, p.length - rest.length), step.hit[0], v) }
    v = took.value
    rest = rest.slice(step.hit[0].length)
  }
  return { ok: true, value: v }
}

const KEYS_SHOWN = 12
/** Where a path stopped: «в esbToken нет .access_token — есть: status, ok, body…». */
function brokenAt(at: string, step: string, v: unknown): string {
  const has = Array.isArray(v) ? `массив · ${v.length}` : v && typeof v === 'object' ? keysText(Object.keys(v)) : v === null || v === undefined ? String(v) : typeof v
  return `в ${at} нет ${step} — там ${has}`
}
const keysText = (keys: string[]) => (keys.length ? `ключи: ${keys.slice(0, KEYS_SHOWN).join(', ')}${keys.length > KEYS_SHOWN ? ', …' : ''}` : 'пустой объект')

/** A value as a template takes it: a text as it is, an object as JSON, none — empty. */
export const valueText = (v: unknown): string => (v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))

/** A {{ path }} placeholder in a text (global: reset lastIndex before exec loops). */
export const TEMPLATE = /\{\{\s*([^{}]+?)\s*\}\}/g

/** A {{ path }} whose value is in the note but the path into it is wrong: where it stopped, what is there. */
export interface BrokenPath {
  path: string
  why: string
}
/** Broken paths in lines: «{{esbToken.access_token}}: в esbToken нет .access_token — там ключи: …». */
export const brokenPathsText = (broken: readonly BrokenPath[]) => [...new Set(broken.map((b) => `{{${b.path}}}: ${b.why}`))].join('\n')

/**
 * Fills {{ path }} with the values (objects as JSON); paths without a value stay as they are and are listed (`missing`
 * — all of them); `broken` — the ones of them whose value is in the note but the path into it is wrong. `write` — how
 * a value's text goes in at its place (the placeholder's offset); none — as it is.
 */
export function interpolate(text: string, ctx: Values, write: (value: string, at: number) => string = (v) => v): { text: string; missing: string[]; broken: BrokenPath[] } {
  const missing: string[] = []
  const broken: BrokenPath[] = []
  const out = text.replace(TEMPLATE, (all, path: string, at: number) => {
    const r = resolvePath(ctx, path)
    if (!r.ok) {
      missing.push(path)
      if (r.broken) broken.push({ path, why: r.broken })
      return all
    }
    return write(valueText(r.value), at)
  })
  return { text: out, missing, broken }
}
/** A JSON template filled: a value put inside a string literal is escaped (its quotes, line breaks stay the string's); elsewhere it goes as it is. */
export const interpolateJson = (template: string, ctx: Values): ReturnType<typeof interpolate> => interpolate(template, ctx, jsonWriter(template, TEMPLATE))

/** The error text of placeholders without a value (a block that gives them has not run yet). */
export function missingValuesError(missing: string[], broken: readonly BrokenPath[] = []): string {
  const wrong = new Set(broken.map((b) => b.path))
  const absent = [...new Set(missing)].filter((m) => !wrong.has(m))
  return [absent.length ? `Нет значения: ${absent.map((m) => `{{${m}}}`).join(', ')} — выполните блок, который его даёт` : '', broken.length ? `Неверный путь к значению:\n${brokenPathsText(broken)}` : '']
    .filter(Boolean)
    .join('\n')
}

/** A value in a few words: «массив · 120», «объект · 8 ключей», a short text. */
export function summary(v: unknown): string {
  if (v === undefined) return 'нет значения'
  if (v === null) return 'null'
  if (Array.isArray(v)) return `массив · ${v.length}`
  if (typeof v === 'object') return `объект · ${Object.keys(v as object).length} ${plural(Object.keys(v as object).length, 'ключ', 'ключа', 'ключей')}`
  const s = String(v)
  return s.length > 60 ? `${s.slice(0, 60)}…` : s
}
const plural = (n: number, one: string, few: string, many: string) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many)

/** A value on one line, cut at 120 characters (the {{ value }} chips in the text). */
export function inlineValue(v: unknown): string {
  const s = v === undefined || v === null ? String(v) : typeof v === 'object' ? JSON.stringify(v) : String(v)
  return s.length > 120 ? `${s.slice(0, 120)}…` : s
}

/** A value as pretty JSON (for showing), cut when huge. */
export function prettyValue(v: unknown, max = 200_000): string {
  let s: string
  try {
    s = typeof v === 'string' ? v : JSON.stringify(v, null, 2)
  } catch {
    s = String(v)
  }
  return s.length > max ? `${s.slice(0, max)}\n… (обрезано: ${Math.round(s.length / 1024)} КБ)` : s
}

/**
 * A value as a file to keep — whole, never cut: an object (or a text of JSON) as pretty JSON, any other text as it
 * is; `parse` — a text is read as JSON when it is one (an answer's body).
 */
export function valueFile(v: unknown, parse = false): { text: string; ext: 'json' | 'txt' } {
  if (typeof v === 'string') {
    if (parse && /^\s*[[{]/.test(v))
      try {
        return { text: JSON.stringify(JSON.parse(v), null, 2), ext: 'json' }
      } catch {
        // not JSON after all — the text as it is
      }
    return { text: v, ext: 'txt' }
  }
  try {
    const s = JSON.stringify(v, null, 2)
    return s === undefined ? { text: String(v), ext: 'txt' } : { text: s, ext: 'json' }
  } catch {
    return { text: String(v), ext: 'txt' }
  }
}

/** A deep copy through JSON (what crosses to another process, what is kept in the runs file). */
export const jsonClone = <T>(v: T): T => JSON.parse(JSON.stringify(v ?? null)) as T
