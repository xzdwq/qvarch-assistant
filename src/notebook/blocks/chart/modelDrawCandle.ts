import { yAxis, xBands } from './modelDrawAxes'
import { niceScale } from './modelScale'
import { emptyScene, type DrawFn } from './modelScene'
import type { ChartData } from './modelStats'

/**
 * Japanese candles (K-lines) — prices and rates: a candle per label, its body from the open to the close (up — the
 * rise's colour, down — the fall's), its wick from the low to the high.
 */

/** A candle's four prices. */
export interface Candle {
  open: number
  high: number
  low: number
  close: number
}
const OHLC = ['open', 'high', 'low', 'close'] as const
/** The series' names each price is known by (Russian and English, short and long). */
const OHLC_NAMES: Record<(typeof OHLC)[number], RegExp> = {
  open: /^(open|o|откр\p{L}*|начал\p{L}*)$/iu,
  high: /^(high|h|max|макс\p{L}*|высок\p{L}*)$/iu,
  low: /^(low|l|min|мин\p{L}*|низк\p{L}*)$/iu,
  close: /^(close|c|закр\p{L}*|конеч\p{L}*)$/iu,
}
const fin = (v: number | undefined): v is number => v !== undefined && Number.isFinite(v)

/** A candle of its four prices (none — no open or close; the high and the low widened to take them in). */
function candleOf(open?: number, high?: number, low?: number, close?: number): Candle | undefined {
  if (!fin(open) || !fin(close)) return undefined
  return { open, close, high: Math.max(open, close, fin(high) ? high : -Infinity), low: Math.min(open, close, fin(low) ? low : Infinity) }
}
const nameIs = (k: (typeof OHLC)[number]) => (name: string) => OHLC_NAMES[k].test(name.trim())

/**
 * The candles of the data, along their labels:
 * - the four prices in the labels (a table of them with no column of periods — its heads the labels): a candle per series (row);
 * - the series named as the four prices: a candle per label;
 * - two series and more: a candle per label from the first series to the last (rows compared: what each became), its
 *   wick from the least to the most of them all — four series of the prices in their order make the same candles;
 * - one series — the closes: a candle from one close to the next (a rate's day by day).
 * None — a label with no price.
 */
export function candlesOf(d: ChartData): { labels: string[]; candles: Array<Candle | undefined> } {
  const inLabels = OHLC.map((k) => d.labels.findIndex(nameIs(k)))
  if (inLabels.every((i) => i >= 0)) return { labels: d.series.map((s) => s.name), candles: d.series.map((s) => candleOf(...(inLabels.map((i) => s.values[i]) as [number, number, number, number]))) }
  const named = OHLC.map((k) => d.series.find((s) => nameIs(k)(s.name)))
  if (named.every(Boolean)) return { labels: d.labels, candles: d.labels.map((_, i) => candleOf(...(named.map((s) => s?.values[i]) as [number, number, number, number]))) }
  if (d.series.length >= 2) {
    const first = d.series[0]
    const last = d.series[d.series.length - 1]
    return {
      labels: d.labels,
      candles: d.labels.map((_, i) => {
        const all = d.series.map((s) => s.values[i]).filter(fin)
        return candleOf(first.values[i], Math.max(...all), Math.min(...all), last.values[i])
      }),
    }
  }
  const closes = d.series[0]?.values ?? []
  let prev: number | undefined
  return {
    labels: d.labels,
    candles: d.labels.map((_, i) => {
      const close = closes[i]
      if (!fin(close)) return undefined
      const open = prev ?? close
      prev = close
      return candleOf(open, undefined, undefined, close)
    }),
  }
}

const candle: DrawFn = (d) => {
  const s = emptyScene()
  const { labels, candles: cs } = candlesOf(d)
  const all = cs.filter((c): c is Candle => !!c)
  if (!all.length) return s
  // (the prices' own range — not from zero: a rate moves within a narrow band)
  const vy = yAxis(s, niceScale(Math.min(...all.map((c) => c.low)), Math.max(...all.map((c) => c.high))))
  const { band, cx } = xBands(s, labels)
  const body = Math.max(1, band * 0.6)
  cs.forEach((c, i) => {
    if (!c) return
    const up = c.close >= c.open
    const color = up ? 'var(--up-fg)' : 'var(--down-fg)'
    const tip = `${labels[i]} · откр ${+c.open.toFixed(4)} · макс ${+c.high.toFixed(4)} · мин ${+c.low.toFixed(4)} · закр ${+c.close.toFixed(4)}`
    s.rects.push({ x: cx(i) - 0.6, y: vy(c.high), w: 1.2, h: Math.max(1, vy(c.low) - vy(c.high)), color, tip })
    s.rects.push({ x: cx(i) - body / 2, y: vy(Math.max(c.open, c.close)), w: body, h: Math.max(1, Math.abs(vy(c.open) - vy(c.close))), color, tip })
  })
  s.legend = [
    { name: 'Рост', color: 'var(--up-fg)' },
    { name: 'Падение', color: 'var(--down-fg)' },
  ]
  return s
}

export const CANDLE_DRAWS = { candle } satisfies Record<string, DrawFn>
