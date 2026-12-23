import { seriesColor } from './model'
import type { ChartData } from './modelStats'

/**
 * A chart drawn: what each type gives (modelDraw) — lines of the grid, rectangles, shapes, dots and texts in the
 * chart's box, its legend. The component only puts them on the SVG: no type is known to it.
 */

/** The chart's box (the SVG's viewBox) and the room round its plot. */
export const W = 640
export const H = 280
export const PAD = { l: 48, r: 16, t: 14, b: 34 } as const

export interface SceneLine {
  x1: number
  y1: number
  x2: number
  y2: number
  /** the zero line, an axis */
  strong?: boolean
}
/** What a text is: an axis's number or label, a thing's label, a value on it, a total in the middle. */
export const TEXT_KINDS = ['axis', 'label', 'value', 'total'] as const
export type TextKind = (typeof TEXT_KINDS)[number]
export interface SceneText {
  x: number
  y: number
  text: string
  anchor: 'start' | 'middle' | 'end'
  kind: TextKind
}
export interface SceneRect {
  x: number
  y: number
  w: number
  h: number
  color: string
  opacity?: number
  tip: string
}
/** A path: filled (an area, a slice) and / or stroked (a line, a ring). */
export interface SceneShape {
  d: string
  fill?: string
  stroke?: string
  opacity?: number
  tip?: string
}
export interface SceneDot {
  x: number
  y: number
  color: string
  tip: string
}
export interface Scene {
  grid: SceneLine[]
  /** In their order: areas under the lines go first. */
  shapes: SceneShape[]
  rects: SceneRect[]
  dots: SceneDot[]
  texts: SceneText[]
  legend: Array<{ name: string; color: string }>
}
export const emptyScene = (): Scene => ({ grid: [], shapes: [], rects: [], dots: [], texts: [], legend: [] })
/** How a type draws its data. */
export type DrawFn = (d: ChartData, o: { stacked: boolean }) => Scene

/** The legend of the series (each its colour). */
export const seriesLegend = (d: ChartData) => d.series.map((s, i) => ({ name: s.name, color: seriesColor(i) }))
/** A value as a tip shows it. */
export const tipOf = (label: string, name: string, v: number) => `${label} · ${name}: ${+v.toFixed(4)}`
export const xy = (x: number, y: number) => `${x.toFixed(1)},${y.toFixed(1)}`
