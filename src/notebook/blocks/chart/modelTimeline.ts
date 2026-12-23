import { num, type DataTable } from './model'
import type { ChartAgg } from './modelKinds'
import { aggregate } from './modelAgg'
import { DATE_PRESETS, findDates, searchFormats } from '../../../shared/dateFormat'
import type { ChartData } from './modelStats'

/**
 * «Динамика по датам»: a table's rows by the dates of a column — a point per day, week or month (by how long the
 * dates span), the empty periods between them too; a point is how many rows, or the numbers of a column aggregated.
 */

const DAY = 864e5
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'] as const
/** The periods a timeline is cut into: how long a span each suits, a date's period start, the next start, a label. */
const PERIODS = [
  { upTo: 45 * DAY, start: (t: number) => t, next: (t: number) => t + DAY, label: (d: Date) => `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}` },
  { upTo: 26 * 7 * DAY, start: (t: number) => t - ((new Date(t).getUTCDay() + 6) % 7) * DAY, next: (t: number) => t + 7 * DAY, label: (d: Date) => `с ${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}` },
  {
    upTo: Infinity,
    start: (t: number) => Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth(), 1),
    next: (t: number) => Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth() + 1, 1),
    label: (d: Date) => `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`,
  },
] as const
const pad = (n: number) => String(n).padStart(2, '0')
/** The most points drawn (a longer span — a coarser period). */
const MAX_POINTS = 400

/** A cell's date: its day's start (UTC); none — no date in it. */
export type DayOf = (s: string) => number | undefined

/**
 * Dates read in the formats given (shared/dateFormat: the date component's formats, the person's own too) — the first
 * date of a cell, with a time after it or not; an ISO stamp (`2026-12-23T10:00`) always. Each cell read once.
 */
export function dayReader(formats: readonly string[]): DayOf {
  const seen = new Map<string, number | undefined>()
  const read = (s: string): number | undefined => {
    const v = findDates(s, formats)[0]?.value
    const [y, mo, d] = v ? v.day.split('-') : (/(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s)?.slice(1) ?? [])
    if (!y) return undefined
    const t = Date.UTC(Number(y), Number(mo) - 1, Number(d))
    return new Date(t).getUTCDate() === Number(d) ? t : undefined
  }
  return (s) => {
    if (!seen.has(s)) seen.set(s, read(s))
    return seen.get(s)
  }
}
/** The formats read when none are given: ISO and the date component's own. */
export const BUILTIN_DATE_FORMATS: readonly string[] = searchFormats(['yyyy-MM-dd', ...DATE_PRESETS])
/** A cell's date in the built-in formats: `2026-12-23`, `23.12.2026`, `23 декабря 2026`… */
export const dayOf: DayOf = dayReader(BUILTIN_DATE_FORMATS)

/** The rows by their dates (`dateCol` -1 — the first column of dates); `valueCol` -1 — rows counted. */
export function timeline(t: DataTable, dateCol: number, valueCol: number, agg: ChartAgg, days: DayOf): ChartData {
  const isDates = (c: number) => {
    const filled = t.rows.map((r) => (r[c] ?? '').trim()).filter(Boolean)
    return filled.length > 0 && filled.filter((s) => days(s) !== undefined).length * 2 >= filled.length
  }
  const c = dateCol >= 0 ? dateCol : t.head.findIndex((_, i) => isDates(i))
  const dated = c < 0 ? [] : t.rows.flatMap((r) => (days(r[c] ?? '') === undefined ? [] : [{ day: days(r[c] ?? '')!, v: valueCol >= 0 ? num(r[valueCol] ?? '') : 1 }]))
  if (!dated.length) return { labels: [], series: [] }
  const lo = Math.min(...dated.map((x) => x.day))
  const hi = Math.max(...dated.map((x) => x.day))
  const period = PERIODS.find((p) => hi - lo <= p.upTo && (hi - lo) / (p.next(lo) - lo) <= MAX_POINTS) ?? PERIODS[PERIODS.length - 1]
  const buckets = new Map<number, number[]>()
  for (let at = period.start(lo); at <= hi; at = period.next(at)) buckets.set(at, [])
  for (const x of dated) buckets.get(period.start(x.day))?.push(x.v)
  const counting = valueCol < 0
  const values = [...buckets.values()].map((xs) => (counting ? xs.length : aggregate(agg, xs)))
  const name = counting ? 'Строк' : (t.head[valueCol]?.trim() ?? 'Значение')
  return { labels: [...buckets.keys()].map((at) => period.label(new Date(at))), series: [{ name, values }] }
}
