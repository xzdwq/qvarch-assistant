import { seriesColor } from './model'
import { clip, fmtNum, niceScale } from './modelScale'
import { emptyScene, H, PAD, seriesLegend, tipOf, W, xy, type DrawFn } from './modelScene'

/** The charts without axes: a pie, a ring, a radar, a funnel, a heat map. */

const fin = (v: number) => Number.isFinite(v)
const pct = (v: number, total: number) => Math.round((v / (total || 1)) * 1000) / 10

/**
 * Slices of a whole (`hole` — the ring's inner part, 0 — a full pie), the total inside a ring: one series — one
 * circle; several — a circle per series side by side, its name over it (no series is left out).
 */
const slices =
  (hole: number): DrawFn =>
  (d) => {
    const s = emptyScene()
    const k = d.series.length
    if (!k) return s
    const cw = W / k
    const R = k === 1 ? 110 : Math.max(22, Math.min(110, cw / 2 - 12, (H - 44) / 2))
    const shown = new Set<number>()
    d.series.forEach((ser, si) => {
      const vals = ser.values.map((v) => (fin(v) && v > 0 ? v : 0))
      const total = vals.reduce((a, b) => a + b, 0)
      const r = R * hole
      const C = { x: cw * (si + 0.5), y: k === 1 ? H / 2 : H / 2 + 12 }
      if (k > 1) s.texts.push({ x: C.x, y: C.y - R - 10, text: clip(ser.name, Math.max(4, Math.floor(cw / 7))), anchor: 'middle', kind: 'label' })
      const at = (a: number, rad: number) => xy(C.x + rad * Math.cos(a), C.y + rad * Math.sin(a))
      let a0 = -Math.PI / 2
      vals.forEach((v, i) => {
        if (!v) return
        shown.add(i)
        const a1 = a0 + (v / total) * Math.PI * 2
        const large = a1 - a0 > Math.PI ? 1 : 0
        // (one slice is the whole: two half circles — an arc cannot end where it starts)
        const whole = `M${C.x - R},${C.y} a${R},${R} 0 1,0 ${R * 2},0 a${R},${R} 0 1,0 ${-R * 2},0` + (r ? ` M${C.x - r},${C.y} a${r},${r} 0 1,1 ${r * 2},0 a${r},${r} 0 1,1 ${-r * 2},0` : '')
        const part = r ? `M${at(a0, R)} A${R},${R} 0 ${large},1 ${at(a1, R)} L${at(a1, r)} A${r},${r} 0 ${large},0 ${at(a0, r)} Z` : `M${xy(C.x, C.y)} L${at(a0, R)} A${R},${R} 0 ${large},1 ${at(a1, R)} Z`
        const who = k > 1 ? `${d.labels[i]} · ${ser.name}` : d.labels[i]
        s.shapes.push({ d: v >= total ? whole : part, fill: seriesColor(i), stroke: 'var(--bg)', tip: `${who}: ${+v.toFixed(4)} (${pct(v, total)}%)` })
        a0 = a1
      })
      if (r && total) s.texts.push({ x: C.x, y: C.y + 6, text: fmtNum(total), anchor: 'middle', kind: 'total' })
      // (one circle: its shares in the legend)
      if (k === 1) s.legend = vals.flatMap((v, i) => (v ? [{ name: `${d.labels[i]} — ${pct(v, total)}%`, color: seriesColor(i) }] : []))
    })
    if (k > 1) s.legend = [...shown].sort((a, b) => a - b).map((i) => ({ name: d.labels[i], color: seriesColor(i) }))
    return s
  }

/** Every series as a ring round the labels' axes (the values from the centre out). */
const radar: DrawFn = (d) => {
  const s = emptyScene()
  const n = d.labels.length
  if (n < 3) return s
  const R = H / 2 - 30
  const C = { x: W / 2, y: H / 2 }
  const hi = niceScale(0, Math.max(0, ...d.series.flatMap((x) => x.values.filter(fin)))).hi
  const angle = (i: number) => -Math.PI / 2 + (i / n) * Math.PI * 2
  const point = (i: number, v: number) => ({ x: C.x + R * (v / hi) * Math.cos(angle(i)), y: C.y + R * (v / hi) * Math.sin(angle(i)) })
  const ring = (f: (i: number) => { x: number; y: number }) => `${d.labels.map((_, i) => `${i ? 'L' : 'M'}${xy(f(i).x, f(i).y)}`).join(' ')} Z`
  for (const k of [0.25, 0.5, 0.75, 1]) s.shapes.push({ d: ring((i) => point(i, hi * k)), stroke: 'var(--border)' })
  d.labels.forEach((l, i) => {
    const end = point(i, hi)
    s.grid.push({ x1: C.x, y1: C.y, x2: end.x, y2: end.y })
    const out = point(i, hi * 1.12)
    const cos = Math.cos(angle(i))
    s.texts.push({ x: out.x, y: out.y + 4, text: clip(l, 16), anchor: Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end', kind: 'axis' })
  })
  s.texts.push({ x: C.x + 4, y: C.y - R - 2, text: fmtNum(hi), anchor: 'start', kind: 'axis' })
  d.series.forEach((ser, si) => {
    const color = seriesColor(si)
    const v = (i: number) => (fin(ser.values[i]) ? Math.max(0, ser.values[i]) : 0)
    s.shapes.push({ d: ring((i) => point(i, v(i))), fill: color, stroke: color, opacity: 0.18 })
    d.labels.forEach((l, i) => s.dots.push({ ...point(i, v(i)), color, tip: tipOf(l, ser.name, v(i)) }))
  })
  s.legend = seriesLegend(d)
  return s
}

/**
 * Stages narrowing down: each one's value and its part of the first stage — one series one funnel; several — a funnel
 * per series side by side, its name over it (no series is left out).
 */
const funnel: DrawFn = (d) => {
  const s = emptyScene()
  const k = d.series.length
  if (!k) return s
  const left = 170
  const head = k > 1 ? 18 : 0
  const colW = (W - PAD.r - left) / k
  const rowH = (H - PAD.t - 8 - head) / Math.max(1, d.labels.length)
  d.labels.forEach((l, i) => s.texts.push({ x: left - 8, y: PAD.t + head + rowH * i + rowH / 2 + 4, text: clip(l ?? '', 22), anchor: 'end', kind: 'label' }))
  d.series.forEach((ser, si) => {
    const vals = ser.values.map((v) => (fin(v) && v > 0 ? v : 0))
    const max = Math.max(0, ...vals) || 1
    const x0 = left + colW * si
    const span = colW - (k > 1 ? 8 : 0)
    if (k > 1) s.texts.push({ x: x0 + span / 2, y: PAD.t + 10, text: clip(ser.name, Math.max(4, Math.floor(colW / 7))), anchor: 'middle', kind: 'label' })
    vals.forEach((v, i) => {
      const w = Math.max(2, (v / max) * span)
      const y = PAD.t + head + rowH * i
      const who = k > 1 ? `${d.labels[i]} · ${ser.name}` : d.labels[i]
      s.rects.push({ x: x0 + (span - w) / 2, y: y + 2, w, h: rowH - 4, color: seriesColor(k > 1 ? si : i), tip: `${who}: ${+v.toFixed(4)} (${pct(v, vals[0])}% от первого)` })
      s.texts.push({ x: x0 + span / 2, y: y + rowH / 2 + 4, text: i ? `${fmtNum(v)} · ${pct(v, vals[0])}%` : fmtNum(v), anchor: 'middle', kind: 'value' })
    })
  })
  return s
}

/** The labels down, the series across, each cell coloured by its value (the higher — the brighter). */
const heatmap: DrawFn = (d) => {
  const s = emptyScene()
  const k = d.series.length
  const n = d.labels.length
  if (!k || !n) return s
  const all = d.series.flatMap((x) => x.values.filter(fin))
  const lo = Math.min(...all)
  const hi = Math.max(...all)
  const left = 130
  const head = 30
  const cw = (W - left - PAD.r) / k
  const ch = (H - head - 6) / n
  d.series.forEach((ser, c) => s.texts.push({ x: left + cw * (c + 0.5), y: head - 10, text: clip(ser.name, Math.max(3, Math.floor(cw / 7))), anchor: 'middle', kind: 'axis' }))
  d.labels.forEach((l, r) => {
    s.texts.push({ x: left - 6, y: head + ch * (r + 0.5) + 4, text: clip(l, 18), anchor: 'end', kind: 'axis' })
    d.series.forEach((ser, c) => {
      const v = ser.values[r]
      const t = fin(v) ? (hi > lo ? (v - lo) / (hi - lo) : 1) : 0
      s.rects.push({ x: left + cw * c + 1, y: head + ch * r + 1, w: cw - 2, h: ch - 2, color: seriesColor(0), opacity: fin(v) ? 0.08 + 0.92 * t : 0.03, tip: fin(v) ? tipOf(l, ser.name, v) : `${l} · ${ser.name}: —` })
      if (fin(v) && ch >= 14 && cw >= 28) s.texts.push({ x: left + cw * (c + 0.5), y: head + ch * (r + 0.5) + 4, text: fmtNum(v), anchor: 'middle', kind: 'value' })
    })
  })
  return s
}

export const ROUND_DRAWS = { pie: slices(0), donut: slices(0.58), radar, funnel, heatmap } satisfies Record<string, DrawFn>
