/**
 * Dates written in text by a format (`dd.MM.yyyy`, `d MMMM yyyy`, `yyyy-MM-dd HH:mm`…): made from a day (and a time),
 * read back, found in a line — the editor puts a calendar by each date it finds in a known format.
 * Tokens: yyyy, yy, MMMM (месяца), MM, M, dddd (день недели), dd, d, HH, H, mm; anything else is said as it is.
 */

/** A date: its day `YYYY-MM-DD`, its time `HH:mm` (none — a day only). */
export interface DateValue {
  day: string
  time?: string
}

/** The formats offered (the time — any of them with « HH:mm»). */
export const DATE_PRESETS = ['dd.MM.yyyy', 'd MMMM yyyy', 'yyyy-MM-dd', 'dddd, d MMMM yyyy', 'dd.MM.yy'] as const
export const DEFAULT_DATE_FORMAT = 'dd.MM.yyyy'
export const TIME_SUFFIX = ' HH:mm'

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота']
const pad = (n: number) => String(n).padStart(2, '0')

/** What a date's parts are while it is read. */
interface Parts {
  y?: number
  m?: number
  d?: number
  h?: number
  min?: number
}
interface Token {
  /** Its pattern (one group). */
  re: string
  put(d: Date): string
  take(s: string, p: Parts): void
}
const TOKENS: Record<string, Token> = {
  yyyy: { re: '(\\d{4})', put: (d) => String(d.getFullYear()), take: (s, p) => void (p.y = Number(s)) },
  yy: { re: '(\\d{2})', put: (d) => pad(d.getFullYear() % 100), take: (s, p) => void (p.y = 2000 + Number(s)) },
  MMMM: { re: `(${MONTHS.join('|')})`, put: (d) => MONTHS[d.getMonth()], take: (s, p) => void (p.m = MONTHS.indexOf(s.toLowerCase()) + 1) },
  MM: { re: '(\\d{2})', put: (d) => pad(d.getMonth() + 1), take: (s, p) => void (p.m = Number(s)) },
  M: { re: '(\\d{1,2})', put: (d) => String(d.getMonth() + 1), take: (s, p) => void (p.m = Number(s)) },
  dddd: { re: `(${WEEKDAYS.join('|')})`, put: (d) => WEEKDAYS[d.getDay()], take: () => undefined },
  dd: { re: '(\\d{2})', put: (d) => pad(d.getDate()), take: (s, p) => void (p.d = Number(s)) },
  d: { re: '(\\d{1,2})', put: (d) => String(d.getDate()), take: (s, p) => void (p.d = Number(s)) },
  HH: { re: '(\\d{2})', put: (d) => pad(d.getHours()), take: (s, p) => void (p.h = Number(s)) },
  H: { re: '(\\d{1,2})', put: (d) => String(d.getHours()), take: (s, p) => void (p.h = Number(s)) },
  mm: { re: '(\\d{2})', put: (d) => pad(d.getMinutes()), take: (s, p) => void (p.min = Number(s)) },
}
/** Longer tokens first (`MMMM` before `MM` before `M`). */
const TOKEN_NAMES = Object.keys(TOKENS).sort((a, b) => b.length - a.length)

type Piece = { token: string } | { text: string }
function pieces(fmt: string): Piece[] {
  const out: Piece[] = []
  for (let i = 0; i < fmt.length; ) {
    const t = TOKEN_NAMES.find((n) => fmt.startsWith(n, i))
    if (t) {
      out.push({ token: t })
      i += t.length
    } else {
      const last = out[out.length - 1]
      if (last && 'text' in last) last.text += fmt[i]
      else out.push({ text: fmt[i] })
      i++
    }
  }
  return out
}
/** The format says a time. */
export const hasTime = (fmt: string) => pieces(fmt).some((p) => 'token' in p && /^H/.test(p.token))
/** The format with a time or without. */
export const withTime = (fmt: string, on: boolean): string => {
  const base = fmt.replace(/\s*H{1,2}:mm$/, '')
  return on ? `${base}${TIME_SUFFIX}` : base
}
/** A format worth keeping: it says a day, a month and a year. */
export function isDateFormat(fmt: string): boolean {
  const ts = pieces(fmt).flatMap((p) => ('token' in p ? [p.token] : []))
  return ts.some((t) => t.startsWith('y')) && ts.some((t) => t.startsWith('M')) && ts.some((t) => t === 'd' || t === 'dd')
}

/** A date written by the format. */
export function formatDate(v: DateValue, fmt: string): string {
  const [y, m, d] = v.day.split('-').map(Number)
  const [h, min] = (v.time ?? '00:00').split(':').map(Number)
  const at = new Date(y, m - 1, d, h, min)
  return pieces(fmt)
    .map((p) => ('token' in p ? TOKENS[p.token].put(at) : p.text))
    .join('')
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const sourceOf = (fmt: string) => pieces(fmt).map((p) => ('token' in p ? TOKENS[p.token].re : escapeRe(p.text))).join('')
/** The parts read into a date (none — not a real date / time). */
function valueOf(fmt: string, groups: string[]): DateValue | undefined {
  const p: Parts = {}
  const tokens = pieces(fmt).flatMap((x) => ('token' in x ? [x.token] : []))
  tokens.forEach((t, i) => TOKENS[t].take(groups[i], p))
  if (p.y === undefined || !p.m || !p.d) return undefined
  const at = new Date(p.y, p.m - 1, p.d)
  if (at.getMonth() !== p.m - 1 || at.getDate() !== p.d) return undefined
  const day = `${p.y}-${pad(p.m)}-${pad(p.d)}`
  if (p.h === undefined) return { day }
  if (p.h > 23 || (p.min ?? 0) > 59) return undefined
  return { day, time: `${pad(p.h)}:${pad(p.min ?? 0)}` }
}
/** A whole text read by the format (none — it is not a date of it). */
export function parseDate(text: string, fmt: string): DateValue | undefined {
  const m = new RegExp(`^${sourceOf(fmt)}$`, 'iu').exec(text.trim())
  return m ? valueOf(fmt, m.slice(1)) : undefined
}
/** A text read by the first of the formats it is a date of. */
export function parseDateAny(text: string, formats: readonly string[]): { value: DateValue; fmt: string } | undefined {
  for (const fmt of formats) {
    const value = parseDate(text, fmt)
    if (value) return { value, fmt }
  }
  return undefined
}

/** A date found in a line: where, how long, its value, its format. */
export interface DateSpan {
  at: number
  len: number
  value: DateValue
  fmt: string
}
/** The dates of a line in any of the formats (the longest where two overlap: a date with its time over the date). */
export function findDates(line: string, formats: readonly string[]): DateSpan[] {
  const all: DateSpan[] = []
  for (const fmt of formats) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${sourceOf(fmt)}(?![\\p{L}\\p{N}])`, 'giu')
    for (const m of line.matchAll(re)) {
      const value = valueOf(fmt, m.slice(1))
      if (value) all.push({ at: m.index ?? 0, len: m[0].length, value, fmt })
    }
  }
  all.sort((a, b) => b.len - a.len || a.at - b.at)
  const out: DateSpan[] = []
  for (const s of all) if (!out.some((o) => s.at < o.at + o.len && o.at < s.at + s.len)) out.push(s)
  return out.sort((a, b) => a.at - b.at)
}
/** The formats a text's dates are looked for in: the ones given, each also with a time. */
export const searchFormats = (formats: readonly string[]): string[] => [...new Set(formats.flatMap((f) => [withTime(f, true), withTime(f, false)]))]
