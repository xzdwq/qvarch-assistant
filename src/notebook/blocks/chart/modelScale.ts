/** A chart's scale: a range rounded to a nice step, its ticks, numbers written short. */

export interface Scale {
  lo: number
  hi: number
  step: number
}
/** The range `lo…hi` widened to a nice step (1, 2, 2.5, 5 × 10ⁿ), about `parts` of them. */
export function niceScale(lo: number, hi: number, parts = 5): Scale {
  let a = Number.isFinite(lo) ? lo : 0
  let b = Number.isFinite(hi) ? hi : 1
  if (b === a) b = a + 1
  if (b < a) [a, b] = [b, a]
  const raw = (b - a) / parts
  const p = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw) ?? raw
  return { lo: Math.floor(a / step) * step, hi: Math.ceil(b / step) * step, step }
}
/** The scale's ticks, from its low end to its high one. */
export function scaleTicks(s: Scale): number[] {
  const out: number[] = []
  for (let v = s.lo; v <= s.hi + s.step * 1e-6; v += s.step) out.push(Math.round(v * 1e6) / 1e6)
  return out
}
/** A number short: 12.5k, 3.1M, 0.25. */
export const fmtNum = (v: number): string => (Math.abs(v) >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e4 ? `${+(v / 1e3).toFixed(1)}k` : String(+v.toFixed(2)))
/** A label cut to `n` letters (an ellipsis when cut). */
export const clip = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
