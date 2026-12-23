import { fenceBodyLines } from '../../domain/fence'
import { cellNumber } from '../../../shared/notebook/cellNumber'
import { isChartAgg, isChartLabels, isChartStat, isChartType, type ChartAgg, type ChartLabels, type ChartStat, type ChartType } from './modelKinds'

/**
 * The chart component's model: ```chart with its settings (`key: value` lines) and its own table of data (| ; tab
 * or ,) — or `source:` a table of the note by its name, read live. `stat:` — what of the table it shows (modelStats).
 */
export { CHART_TYPES, CHART_STATS, CHART_AGGS, CHART_LABELS, chartTypeOf, chartStatOf, statAsks, type ChartType, type ChartStat, type ChartAgg, type ChartLabels } from './modelKinds'

/** The series' colours, in turn (styles/colors/notebook.css). */
const SERIES_COLORS = Array.from({ length: 8 }, (_, i) => `var(--chart-series-${i + 1})`)
export const seriesColor = (i: number) => SERIES_COLORS[i % SERIES_COLORS.length]

export interface ChartModel {
  type: ChartType
  title: string
  stacked: boolean
  /** A table of the note (its name) the data comes from; empty — the chart's own table. */
  source: string
  stat: ChartStat
  /** Where the labels of a table «as is» come from: a column, or the heads (every column values). */
  labels: ChartLabels
  /** The column of labels / groups / dates / words (empty — the first one). */
  by: string
  /** The column of numbers (empty — every column of numbers, or the first one). */
  value: string
  /** The second grouping (the series of a cross table). */
  split: string
  agg: ChartAgg
  /** How many of the most frequent are shown (0 — as the analysis has it). */
  top: number
  /** The rows a moving average takes. */
  window: number
  /** The own table: the first column — the labels; the others — the series. */
  head: string[]
  rows: string[][]
}
/** A table of data: its head and rows of cells (the own one, or a note's table). */
export interface DataTable {
  head: string[]
  rows: string[][]
}

const DEFAULTS: Omit<ChartModel, 'head' | 'rows'> = { type: 'bar', title: '', stacked: false, source: '', stat: 'values', labels: 'auto', by: '', value: '', split: '', agg: 'sum', top: 0, window: 3 }
const positive = (v: string, fallback: number) => (/^\d+$/.test(v) && Number(v) > 0 ? Number(v) : fallback)
/** Each settings line before the data (`key: value`): read into the model, and written back when not the default. */
const CHART_SETTINGS = {
  type: { read: (m: ChartModel, v: string) => isChartType(v) && (m.type = v), write: (m: ChartModel) => m.type },
  title: { read: (m: ChartModel, v: string) => (m.title = v), write: (m: ChartModel) => m.title },
  stacked: { read: (m: ChartModel, v: string) => (m.stacked = /^(true|yes|да|1)$/i.test(v)), write: (m: ChartModel) => (m.stacked ? 'true' : '') },
  source: { read: (m: ChartModel, v: string) => (m.source = v), write: (m: ChartModel) => m.source },
  stat: { read: (m: ChartModel, v: string) => isChartStat(v) && (m.stat = v), write: (m: ChartModel) => (m.stat === DEFAULTS.stat ? '' : m.stat) },
  labels: { read: (m: ChartModel, v: string) => isChartLabels(v) && (m.labels = v), write: (m: ChartModel) => (m.labels === DEFAULTS.labels ? '' : m.labels) },
  by: { read: (m: ChartModel, v: string) => (m.by = v), write: (m: ChartModel) => m.by },
  value: { read: (m: ChartModel, v: string) => (m.value = v), write: (m: ChartModel) => m.value },
  split: { read: (m: ChartModel, v: string) => (m.split = v), write: (m: ChartModel) => m.split },
  agg: { read: (m: ChartModel, v: string) => isChartAgg(v) && (m.agg = v), write: (m: ChartModel) => (m.agg === DEFAULTS.agg ? '' : m.agg) },
  top: { read: (m: ChartModel, v: string) => (m.top = positive(v, 0)), write: (m: ChartModel) => (m.top ? String(m.top) : '') },
  window: { read: (m: ChartModel, v: string) => (m.window = positive(v, DEFAULTS.window)), write: (m: ChartModel) => (m.window === DEFAULTS.window ? '' : String(m.window)) },
} satisfies Record<string, { read: (m: ChartModel, value: string) => unknown; write: (m: ChartModel) => string }>
type ChartSetting = keyof typeof CHART_SETTINGS
const SETTING_LINE = new RegExp(`^\\s*(${Object.keys(CHART_SETTINGS).join('|')})\\s*:\\s*(.*)$`, 'i')
/** The data's cell separators, by preference; a comma when none of them is there. */
const SEPARATORS = ['|', ';', '\t'] as const

/** A chart's text → its model (unknown settings are data). */
export function parseChart(src: string): ChartModel {
  const m: ChartModel = { ...DEFAULTS, head: [], rows: [] }
  const data: string[] = []
  for (const l of fenceBodyLines(src)) {
    const kv = SETTING_LINE.exec(l)
    if (kv && !data.length) CHART_SETTINGS[kv[1].toLowerCase() as ChartSetting].read(m, kv[2].trim())
    else if (l.trim()) data.push(l)
  }
  const sep = SEPARATORS.find((s) => data.some((l) => l.includes(s))) ?? ','
  const cells = data.map((l) => l.split(sep).map((c) => c.trim()))
  m.head = cells[0] ?? ['Подпись', 'Значение']
  const n = m.head.length
  m.rows = cells.slice(1).map((r) => [...r, ...Array(Math.max(0, n - r.length)).fill('')].slice(0, n))
  return m
}
/** A chart's model → its text (a chart of a note's table keeps no own table). */
export function chartMd(m: ChartModel): string {
  const lines = ['```chart']
  for (const [key, s] of Object.entries(CHART_SETTINGS)) {
    const v = s.write(m)
    if (v) lines.push(`${key}: ${v}`)
  }
  if (!m.source) for (const r of [m.head, ...m.rows]) lines.push(r.map((c) => c.replace(/\|/g, '/')).join(' | '))
  lines.push('```')
  return lines.join('\n')
}
/** A cell as a number (shared/notebook/cellNumber: «1 234,5», «15%», «33¥», «100 USD»…); NaN when it is not one. */
export const num = (s: string): number => cellNumber(s) ?? NaN
/** A new chart: two rows to start from. */
export const NEW_CHART: ChartModel = { ...DEFAULTS, title: 'Новый график', head: ['Подпись', 'Значение'], rows: [['А', '10'], ['Б', '14']] }
