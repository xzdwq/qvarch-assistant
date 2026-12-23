import { num, seriesColor } from './model'
import { clip, fmtNum, niceScale, scaleTicks, type Scale } from './modelScale'
import { emptyScene, H, PAD, seriesLegend, tipOf, W, xy, type DrawFn, type Scene } from './modelScene'
import type { ChartData } from './modelStats'

/** The charts with axes: columns, bars, lines, steps, areas, dots, a waterfall. */

const top = PAD.t
const bottom = H - PAD.b
const fin = (v: number) => Number.isFinite(v)

/** The values' range: of every value (stacked — of the sums at each label), zero always in it. */
function valueScale(d: ChartData, stacked: boolean): Scale {
  let lo = 0
  let hi = 0
  if (stacked)
    d.labels.forEach((_, i) => {
      let pos = 0
      let neg = 0
      for (const s of d.series) if (fin(s.values[i])) s.values[i] >= 0 ? (pos += s.values[i]) : (neg += s.values[i])
      hi = Math.max(hi, pos)
      lo = Math.min(lo, neg)
    })
  else for (const s of d.series) for (const v of s.values) if (fin(v)) ((hi = Math.max(hi, v)), (lo = Math.min(lo, v)))
  return niceScale(lo, hi)
}
/** The vertical axis: its grid and numbers; the value → its height. */
export function yAxis(s: Scene, sc: Scale, left = PAD.l): (v: number) => number {
  const vy = (v: number) => top + (bottom - top) * (1 - (v - sc.lo) / (sc.hi - sc.lo))
  for (const v of scaleTicks(sc)) {
    s.grid.push({ x1: left, x2: W - PAD.r, y1: vy(v), y2: vy(v), strong: v === 0 })
    s.texts.push({ x: left - 6, y: vy(v) + 4, text: fmtNum(v), anchor: 'end', kind: 'axis' })
  }
  return vy
}
/** A band per label along the bottom: its centre; the labels under it (every one that fits). */
export function xBands(s: Scene, labels: readonly string[]): { band: number; cx: (i: number) => number } {
  const band = (W - PAD.l - PAD.r) / Math.max(1, labels.length)
  const cx = (i: number) => PAD.l + band * (i + 0.5)
  const every = Math.max(1, Math.ceil(labels.length / 12))
  labels.forEach((l, i) => i % every === 0 && s.texts.push({ x: cx(i), y: bottom + 16, text: clip(l, 10), anchor: 'middle', kind: 'axis' }))
  return { band, cx }
}

const columns: DrawFn = (d, o) => {
  const s = emptyScene()
  const vy = yAxis(s, valueScale(d, o.stacked))
  const { band, cx } = xBands(s, d.labels)
  const k = d.series.length || 1
  d.labels.forEach((lab, i) => {
    let pos = 0
    let neg = 0
    const x0 = cx(i) - band * 0.35
    const inner = band * 0.7
    d.series.forEach((ser, si) => {
      const v = ser.values[i]
      if (!fin(v)) return
      const tip = tipOf(lab, ser.name, v)
      if (!o.stacked) return void s.rects.push({ x: x0 + (inner / k) * si, y: vy(Math.max(0, v)), w: inner / k - 1, h: Math.abs(vy(v) - vy(0)), color: seriesColor(si), tip })
      const a = v >= 0 ? pos : neg
      v >= 0 ? (pos += v) : (neg += v)
      s.rects.push({ x: x0, y: v >= 0 ? vy(a + v) : vy(a), w: inner, h: Math.abs(vy(a) - vy(a + v)), color: seriesColor(si), tip })
    })
  })
  s.legend = seriesLegend(d)
  return s
}

const bars: DrawFn = (d, o) => {
  const s = emptyScene()
  const sc = valueScale(d, o.stacked)
  const left = PAD.l + 90
  const vx = (v: number) => left + (W - left - PAD.r) * ((v - sc.lo) / (sc.hi - sc.lo))
  for (const v of scaleTicks(sc)) {
    s.grid.push({ x1: vx(v), x2: vx(v), y1: top, y2: bottom, strong: v === 0 })
    s.texts.push({ x: vx(v), y: bottom + 16, text: fmtNum(v), anchor: 'middle', kind: 'axis' })
  }
  const bh = (bottom - top) / Math.max(1, d.labels.length)
  const k = d.series.length || 1
  d.labels.forEach((lab, i) => {
    s.texts.push({ x: left - 6, y: top + bh * (i + 0.5) + 4, text: clip(lab, 14), anchor: 'end', kind: 'axis' })
    let pos = 0
    let neg = 0
    const y0 = top + bh * i + bh * 0.15
    const inner = bh * 0.7
    d.series.forEach((ser, si) => {
      const v = ser.values[i]
      if (!fin(v)) return
      const tip = tipOf(lab, ser.name, v)
      if (!o.stacked) return void s.rects.push({ x: vx(Math.min(0, v)), y: y0 + (inner / k) * si, w: Math.abs(vx(v) - vx(0)), h: inner / k - 1, color: seriesColor(si), tip })
      const a = v >= 0 ? pos : neg + v
      v >= 0 ? (pos += v) : (neg += v)
      s.rects.push({ x: vx(a), y: y0, w: Math.abs(vx(a + Math.abs(v)) - vx(a)), h: inner, color: seriesColor(si), tip })
    })
  })
  s.legend = seriesLegend(d)
  return s
}

/** Lines through the points: straight, in steps, or areas under them (stacked — each on the ones before). */
const paths =
  (how: 'line' | 'step' | 'area'): DrawFn =>
  (d, o) => {
    const s = emptyScene()
    const stacked = o.stacked && how === 'area'
    const vy = yAxis(s, valueScale(d, stacked))
    const { cx } = xBands(s, d.labels)
    let base = d.labels.map(() => 0)
    d.series.forEach((ser, si) => {
      const color = seriesColor(si)
      const pts = ser.values.flatMap((v, i) => (fin(v) ? [{ x: cx(i), y: vy(stacked ? base[i] + v : v), v, i }] : []))
      const d0 = pts.map((p, j) => (j === 0 ? `M${xy(p.x, p.y)}` : how === 'step' ? `H${p.x.toFixed(1)} V${p.y.toFixed(1)}` : `L${xy(p.x, p.y)}`)).join(' ')
      if (how === 'area' && pts.length) {
        const floor = stacked ? [...pts].reverse().map((p) => `L${xy(p.x, vy(base[p.i]))}`) : [`L${xy(pts[pts.length - 1].x, vy(0))}`, `L${xy(pts[0].x, vy(0))}`]
        s.shapes.push({ d: `${d0} ${floor.join(' ')} Z`, fill: color, opacity: 0.22 })
      }
      s.shapes.push({ d: d0, stroke: color })
      for (const p of pts) s.dots.push({ x: p.x, y: p.y, color, tip: tipOf(d.labels[p.i], ser.name, p.v) })
      if (stacked) base = base.map((b, i) => b + (fin(ser.values[i]) ? ser.values[i] : 0))
    })
    s.legend = seriesLegend(d)
    return s
  }

/** Dots by two numbers: the labels along (numbers — by their value, else in turn), the values up. */
const dots: DrawFn = (d) => {
  const s = emptyScene()
  const vy = yAxis(s, valueScale(d, false))
  const asNum = d.labels.map(num)
  const numeric = asNum.length > 0 && asNum.every(fin)
  const xs = numeric ? asNum : d.labels.map((_, i) => i + 1)
  const sx = niceScale(Math.min(...xs, numeric ? Infinity : 0), Math.max(...xs))
  const vx = (v: number) => PAD.l + (W - PAD.l - PAD.r) * ((v - sx.lo) / (sx.hi - sx.lo))
  // (numbers along — the scale's ticks; else every label that fits, at its place)
  const every = Math.max(1, Math.ceil(d.labels.length / 12))
  const marks = numeric ? scaleTicks(sx).map((v) => ({ x: vx(v), text: fmtNum(v) })) : d.labels.flatMap((l, i) => (i % every ? [] : [{ x: vx(xs[i]), text: clip(l, 10) }]))
  for (const m of marks) s.texts.push({ x: m.x, y: bottom + 16, text: m.text, anchor: 'middle', kind: 'axis' })
  d.series.forEach((ser, si) => ser.values.forEach((v, i) => fin(v) && s.dots.push({ x: vx(xs[i]), y: vy(v), color: seriesColor(si), tip: tipOf(d.labels[i], ser.name, v) })))
  s.legend = seriesLegend(d)
  return s
}

/**
 * Steps up and down from one bar to the next, the total at the end: each series its own running sum, the series'
 * bars side by side at each label (no series is left out); the rise and the fall by colour, the totals by series.
 */
const waterfall: DrawFn = (d) => {
  const s = emptyScene()
  const k = d.series.length
  if (!k) return s
  const runs = d.series.map((ser) => {
    const vals = ser.values.map((v) => (fin(v) ? v : 0))
    return { name: ser.name, vals, ends: vals.reduce<number[]>((acc, v) => [...acc, (acc[acc.length - 1] ?? 0) + v], []) }
  })
  const all = runs.flatMap((r) => r.ends)
  const vy = yAxis(s, niceScale(Math.min(0, ...all), Math.max(0, ...all)))
  const labels = [...d.labels, 'Итого']
  const { band, cx } = xBands(s, labels)
  const w = (band * 0.7) / k
  const x = (i: number, si: number) => cx(i) - band * 0.35 + w * si
  const who = (label: string, name: string) => (k > 1 ? `${label} · ${name}` : label)
  runs.forEach((run, si) => {
    run.vals.forEach((v, i) => {
      const from = i ? run.ends[i - 1] : 0
      s.rects.push({ x: x(i, si), y: vy(Math.max(from, run.ends[i])), w: w - (k > 1 ? 1 : 0), h: Math.max(1, Math.abs(vy(from) - vy(run.ends[i]))), color: v >= 0 ? 'var(--up-fg)' : 'var(--down-fg)', tip: `${who(labels[i], run.name)}: ${v >= 0 ? '+' : ''}${+v.toFixed(4)} → ${+run.ends[i].toFixed(4)}` })
    })
    const total = run.ends[run.ends.length - 1] ?? 0
    s.rects.push({ x: x(run.vals.length, si), y: vy(Math.max(0, total)), w: w - (k > 1 ? 1 : 0), h: Math.abs(vy(total) - vy(0)), color: seriesColor(si), tip: `${who('Итого', run.name)}: ${+total.toFixed(4)}` })
  })
  s.legend = [
    { name: 'Рост', color: 'var(--up-fg)' },
    { name: 'Снижение', color: 'var(--down-fg)' },
    ...runs.map((r, si) => ({ name: k > 1 ? `Итого · ${r.name}` : 'Итого', color: seriesColor(si) })),
  ]
  return s
}

export const AXIS_DRAWS = { bar: columns, hbar: bars, line: paths('line'), step: paths('step'), area: paths('area'), scatter: dots, waterfall } satisfies Record<string, DrawFn>
