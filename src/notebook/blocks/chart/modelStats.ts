import { num, type ChartModel, type DataTable } from './model'
import { CHART_AGGS, chartStatOf, type ChartLabels, type ChartStat } from './modelKinds'
import { aggregate } from './modelAgg'
import { fmtNum } from './modelScale'
import { dayOf, timeline, type DayOf } from './modelTimeline'

/**
 * What a chart shows of a table — its analysis (`stat:`): a table of any cells (texts, dates, numbers) becomes the
 * labels and the series to draw. A table by the analyses' ids — one function each.
 */

/** What is drawn: the labels along the axis and the series of numbers (NaN — no value there). */
export interface ChartData {
  labels: string[]
  series: Array<{ name: string; values: number[] }>
}
type StatFn = (t: DataTable, m: ChartModel, days: DayOf) => ChartData

/** A column by its name (letter case and spaces around do not count); -1 — none such. */
export const colOf = (head: readonly string[], name: string): number => (name.trim() ? head.findIndex((h) => h.trim().toLowerCase() === name.trim().toLowerCase()) : -1)
const cellsOf = (t: DataTable, c: number) => t.rows.map((r) => (r[c] ?? '').trim())
/** A column of numbers: at least half of its filled cells are numbers. */
export function isNumberColumn(t: DataTable, c: number): boolean {
  const filled = cellsOf(t, c).filter(Boolean)
  return filled.length > 0 && filled.filter((s) => Number.isFinite(num(s))).length * 2 >= filled.length
}
const labelColumn = (t: DataTable, m: ChartModel) => Math.max(0, colOf(t.head, m.by))
/** A column of dates: at least half of its filled cells are dates. */
function isDateColumn(t: DataTable, c: number, days: DayOf): boolean {
  const filled = cellsOf(t, c).filter(Boolean)
  return filled.length > 0 && filled.filter((s) => days(s) !== undefined).length * 2 >= filled.length
}
/** A column of text: neither numbers nor dates (names, statuses, descriptions). */
const isTextColumn = (t: DataTable, c: number, days: DayOf) => cellsOf(t, c).some(Boolean) && !isNumberColumn(t, c) && !isDateColumn(t, c, days)
const columns = (t: DataTable) => t.head.map((_, c) => c)
/**
 * The column to group by: the one named; else the first text column whose values repeat (a category — a status,
 * an owner — not a column of names each once), else the first text one, else the first (none — -1 when `except` is it).
 */
function groupColumn(t: DataTable, name: string, days: DayOf, except = -1): number {
  const named = colOf(t.head, name)
  if (named >= 0) return named
  const texts = columns(t).filter((c) => c !== except && isTextColumn(t, c, days))
  const repeats = texts.find((c) => new Set(cellsOf(t, c).filter(Boolean)).size < cellsOf(t, c).filter(Boolean).length)
  return repeats ?? texts[0] ?? (except === 0 ? -1 : 0)
}
/** The column of words: the one named, else the text column of the longest texts (a description, not a status). */
function wordsColumn(t: DataTable, name: string, days: DayOf): number {
  const named = colOf(t.head, name)
  if (named >= 0) return named
  const avg = (c: number) => cellsOf(t, c).reduce((n, s) => n + s.length, 0) / Math.max(1, t.rows.length)
  return columns(t)
    .filter((c) => isTextColumn(t, c, days))
    .reduce((best, c) => (best < 0 || avg(c) > avg(best) ? c : best), -1)
}
/** The columns of numbers to draw: the one named, else every column of numbers but the labels'. */
function valueColumns(t: DataTable, m: ChartModel, label: number): number[] {
  const named = colOf(t.head, m.value)
  if (named >= 0) return [named]
  return t.head.map((_, c) => c).filter((c) => c !== label && isNumberColumn(t, c))
}
const nameOf = (t: DataTable, c: number) => t.head[c]?.trim() || `Столбец ${c + 1}`

/** How many are shown: the chart's own, else the analysis's. */
const topOf = (m: ChartModel) => m.top || chartStatOf(m.stat).top
/** Counts, the most first: the first `top` (0 — all), the rest summed into «Другие». */
export function topCounts(counts: ReadonlyMap<string, number>, top: number): Array<[string, number]> {
  const all = [...counts].sort((a, b) => b[1] - a[1])
  if (!top || all.length <= top) return all
  const rest = all.slice(top).reduce((n, [, c]) => n + c, 0)
  return [...all.slice(0, top), ['Другие', rest]]
}
const countBy = (keys: readonly string[]) => {
  const out = new Map<string, number>()
  for (const k of keys) if (k) out.set(k, (out.get(k) ?? 0) + 1)
  return out
}

/** Words too common to count (Russian and English). */
const STOP_WORDS = new Set(
  'и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только ее мне было вот от меня еще нет о из ему теперь когда даже ну вдруг ли если уже или ни быть был него до вас нибудь опять уж вам ведь там потом себя ничего ей может они тут где есть надо ней для мы тебя их чем была сам чтоб без будто чего раз тоже себе под будет ж тогда кто этот того потому этого какой совсем ним здесь этом один почти мой тем чтобы нее сейчас были куда зачем всех никогда можно при наконец два об другой хоть после над больше тот через эти нас про всего них какая много разве три эту моя впрочем хорошо свою этой перед иногда лучше чуть том нельзя такой им более всегда конечно всю между это эта также the a an and or of to in on for with at by from is are was were be been it this that as not but if then so than into about its our your their they we you he she them his her'.split(
    ' ',
  ),
)
/** A text's words to count: letters and digits, three and more of them, not all digits, no common word. */
export const wordsOf = (text: string): string[] =>
  (text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).filter((w) => w.length >= 3 && !/^[\d.\-/:]+$/.test(w) && !STOP_WORDS.has(w))

/** Whether the labels are the heads (every column values), by the chart's choice. */
const LABELS_FROM_HEADS: Record<ChartLabels, (t: DataTable, m: ChartModel) => boolean> = {
  // (no column named for them, and the first one holds numbers: it is values, not labels)
  auto: (t, m) => colOf(t.head, m.by) < 0 && t.head.length > 0 && isNumberColumn(t, 0),
  column: () => false,
  heads: () => true,
}
/** The labels of the table are its heads, as the chart's choice resolves («Авто» — by the first column's cells). */
export const labelsFromHeads = (t: DataTable, m: ChartModel): boolean => LABELS_FROM_HEADS[m.labels](t, m)
/**
 * The series as they are: a column of labels (the one named, else the first) — its cells along, a series per column
 * of numbers; or the heads as the labels (`labels`) — each column's numbers its values, a series per row.
 */
function asIs(t: DataTable, m: ChartModel): ChartData {
  if (labelsFromHeads(t, m)) return byHeads(t, m)
  const label = labelColumn(t, m)
  return { labels: cellsOf(t, label), series: valueColumns(t, m, label).map((c) => ({ name: nameOf(t, c), values: t.rows.map((r) => num(r[c] ?? '')) })) }
}
/** The heads along, a series per row (one row — «Значение»). */
function byHeads(t: DataTable, m: ChartModel): ChartData {
  const cols = valueColumns(t, m, -1)
  return { labels: cols.map((c) => nameOf(t, c)), series: t.rows.map((r, i) => ({ name: t.rows.length === 1 ? 'Значение' : `Строка ${i + 1}`, values: cols.map((c) => num(r[c] ?? '')) })) }
}
/** Each series changed value by value (the labels stay). */
const eachSeries = (d: ChartData, f: (xs: number[]) => number[]): ChartData => ({ labels: d.labels, series: d.series.map((s) => ({ name: s.name, values: f(s.values) })) })
const counted = (name: string, pairs: Array<[string, number]>): ChartData => ({ labels: pairs.map((p) => p[0]), series: [{ name, values: pairs.map((p) => p[1]) }] })

const STATS: Record<ChartStat, StatFn> = {
  values: asIs,
  count: (t, m, days) => counted('Количество', topCounts(countBy(cellsOf(t, groupColumn(t, m.by, days))), topOf(m))),
  words: (t, m, days) => {
    // (a column of text — its words; one of numbers or dates, or none of text in the table — each cell one word)
    const c = wordsColumn(t, m.by, days)
    const words = c >= 0 && isTextColumn(t, c, days) ? cellsOf(t, c).flatMap(wordsOf) : (c >= 0 ? [c] : columns(t)).flatMap((i) => cellsOf(t, i))
    return counted('Упоминаний', topCounts(countBy(words), topOf(m)))
  },
  group: (t, m, days) => {
    // (the heads as the labels: each column of numbers made one — the whole table one group)
    if (labelsFromHeads(t, m)) {
      const cols = valueColumns(t, m, -1)
      return { labels: cols.map((c) => nameOf(t, c)), series: [{ name: CHART_AGGS.find((a) => a.id === m.agg)?.title ?? m.agg, values: cols.map((c) => aggregate(m.agg, t.rows.map((r) => num(r[c] ?? '')))) }] }
    }
    const label = groupColumn(t, m.by, days)
    const groups = new Map<string, string[][]>()
    for (const r of t.rows) {
      const k = (r[label] ?? '').trim() || '(пусто)'
      groups.set(k, [...(groups.get(k) ?? []), r])
    }
    const cols = m.agg === 'count' ? [] : valueColumns(t, m, label)
    const series = cols.length ? cols.map((c) => ({ name: nameOf(t, c), values: [...groups.values()].map((rs) => aggregate(m.agg, rs.map((r) => num(r[c] ?? '')))) })) : [{ name: 'Количество', values: [...groups.values()].map((rs) => rs.length) }]
    const order = [...groups.keys()].map((k, i) => ({ k, i }))
    const top = topOf(m)
    if (top) order.sort((a, b) => (series[0].values[b.i] || 0) - (series[0].values[a.i] || 0)).splice(top)
    return { labels: order.map((o) => o.k), series: series.map((s) => ({ name: s.name, values: order.map((o) => s.values[o.i]) })) }
  },
  cross: (t, m, days) => {
    const by = groupColumn(t, m.by, days)
    const split = groupColumn(t, m.split, days, by)
    if (split < 0 || split === by) return STATS.count(t, m, days)
    const keys = topCounts(countBy(cellsOf(t, by)), topOf(m)).map((p) => p[0])
    const parts = topCounts(countBy(cellsOf(t, split)), 8).map((p) => p[0])
    const at = (list: string[], v: string) => (list.includes(v) ? v : list.includes('Другие') ? 'Другие' : '')
    const grid = new Map<string, number>()
    for (const r of t.rows) {
      const k = at(keys, (r[by] ?? '').trim())
      const p = at(parts, (r[split] ?? '').trim())
      if (k && p) grid.set(`${k}\n${p}`, (grid.get(`${k}\n${p}`) ?? 0) + 1)
    }
    return { labels: keys, series: parts.map((p) => ({ name: p, values: keys.map((k) => grid.get(`${k}\n${p}`) ?? 0) })) }
  },
  timeline: (t, m, days) => timeline(t, colOf(t.head, m.by), colOf(t.head, m.value), m.agg, days),
  histogram: (t, m) => {
    // (the column named; none — every number of the table)
    const named = colOf(t.head, m.value)
    const cols = named >= 0 ? [named] : columns(t).filter((c) => isNumberColumn(t, c))
    const xs = cols.flatMap((c) => cellsOf(t, c).map(num)).filter(Number.isFinite)
    if (!xs.length) return { labels: [], series: [] }
    const lo = Math.min(...xs)
    const hi = Math.max(...xs)
    // (one value, or all the same — one interval)
    const bins = hi > lo ? Math.min(15, Math.max(3, Math.ceil(Math.log2(xs.length)) + 1)) : 1
    const step = hi > lo ? (hi - lo) / bins : 0
    const counts = Array<number>(bins).fill(0)
    for (const x of xs) counts[step ? Math.min(bins - 1, Math.floor((x - lo) / step)) : 0]++
    const labels = step ? counts.map((_, i) => `${fmtNum(lo + step * i)}–${fmtNum(lo + step * (i + 1))}`) : [fmtNum(lo)]
    return { labels, series: [{ name: named >= 0 ? `${nameOf(t, named)}: количество` : 'Количество', values: counts }] }
  },
  running: (t, m) =>
    eachSeries(asIs(t, m), (xs) => {
      let sum = 0
      return xs.map((x) => (sum += Number.isFinite(x) ? x : 0))
    }),
  moving: (t, m) =>
    eachSeries(asIs(t, m), (xs) =>
      xs.map((_, i) => {
        const win = xs.slice(Math.max(0, i - m.window + 1), i + 1).filter(Number.isFinite)
        return win.length ? win.reduce((a, b) => a + b, 0) / win.length : NaN
      }),
    ),
  share: (t, m) =>
    eachSeries(asIs(t, m), (xs) => {
      const total = xs.filter(Number.isFinite).reduce((a, b) => a + b, 0)
      return xs.map((x) => (Number.isFinite(x) && total ? Math.round((x / total) * 1000) / 10 : NaN))
    }),
}

/** What the chart draws of a table: by its analysis; dates read as `days` reads them (the date component's formats). */
export const chartData = (t: DataTable, m: ChartModel, days: DayOf = dayOf): ChartData => STATS[m.stat](t, m, days)
