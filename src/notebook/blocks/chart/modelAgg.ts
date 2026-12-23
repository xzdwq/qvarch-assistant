import type { ChartAgg } from './modelKinds'

/** How a group's numbers become one (no numbers — 0 for a sum or a count, no value otherwise). */
const AGG: Record<ChartAgg, (xs: number[]) => number> = {
  sum: (xs) => xs.reduce((a, b) => a + b, 0),
  avg: (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN),
  median: (xs) => {
    if (!xs.length) return NaN
    const s = [...xs].sort((a, b) => a - b)
    const h = Math.floor(s.length / 2)
    return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2
  },
  min: (xs) => (xs.length ? Math.min(...xs) : NaN),
  max: (xs) => (xs.length ? Math.max(...xs) : NaN),
  count: (xs) => xs.length,
}
/** The numbers aggregated (what is no number is left out). */
export const aggregate = (agg: ChartAgg, xs: readonly number[]): number => AGG[agg](xs.filter(Number.isFinite))
