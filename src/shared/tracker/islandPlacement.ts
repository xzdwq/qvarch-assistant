import { ISLAND_PILL, ISLAND_WINDOW, type Dock } from '../island'
import type { IslandLayout } from '../api/appApi'

/** The island window's placement on the screen (main's side): where the pill and its window stand, per dock. */

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}
export type Point = { x: number; y: number }

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

/** The pill's place when none is saved (or it is off every screen): centred at the top of the work area. */
export const defaultPill = (wa: Rect): Point => ({ x: Math.round(wa.x + (wa.width - ISLAND_PILL.width) / 2), y: wa.y + 6 })

/**
 * The pill stuck to an edge, let go with its centre at (cx, cy): at the top / bottom it slides along the edge
 * (kept on the screen); at a side x is that edge and y the pill's centre.
 */
export function stuckPill(dock: Dock, wa: Rect, cx: number, cy: number): Point {
  const alongEdge = () => Math.round(Math.max(wa.x, Math.min(wa.x + wa.width - ISLAND_PILL.width, cx - ISLAND_PILL.width / 2)))
  switch (dock) {
    case 'top':
      return { x: alongEdge(), y: wa.y }
    case 'bottom':
      return { x: alongEdge(), y: wa.y + wa.height - ISLAND_PILL.height }
    case 'left':
      return { x: wa.x, y: Math.round(cy) }
    case 'right':
      return { x: wa.x + wa.width - 1, y: Math.round(cy) }
    default: {
      const never: never = dock
      return never
    }
  }
}

/** At a side edge the window stands around the pill's centre (pillY), inside the work area. */
export const sideTop = (wa: Rect, pillY: number): number => Math.round(Math.max(wa.y, Math.min(wa.y + wa.height - ISLAND_WINDOW.height, pillY - ISLAND_WINDOW.height / 2)))

/** Which way the content grows and how the pill is drawn, for a pill at `pill` on the work area `wa`. */
export function islandLayoutFor(dock: Dock | undefined, pill: Point, wa: Rect): IslandLayout {
  switch (dock) {
    case 'top':
      return { up: false, dock: 'top' }
    case 'bottom':
      return { up: true, dock: 'bottom' }
    case 'left':
    case 'right':
      return { up: false, dock, offset: Math.round(pill.y - sideTop(wa, pill.y)) }
    case undefined:
      // downward by default; upward only when the expanded island would not fit below the pill
      return { up: pill.y + ISLAND_WINDOW.height > wa.y + wa.height }
    default: {
      const never: never = dock
      return never
    }
  }
}

/** The window's top-left for the pill (the window is placed around it, so the pill stays put). */
export function islandWindowPos(dock: Dock | undefined, pill: Point, wa: Rect, up: boolean): Point {
  const cx = Math.round(pill.x - (ISLAND_WINDOW.width - ISLAND_PILL.width) / 2)
  switch (dock) {
    case 'top':
      return { x: cx, y: wa.y }
    case 'bottom':
      return { x: cx, y: wa.y + wa.height - ISLAND_WINDOW.height }
    case 'left':
      return { x: wa.x, y: sideTop(wa, pill.y) }
    case 'right':
      return { x: wa.x + wa.width - ISLAND_WINDOW.width, y: sideTop(wa, pill.y) }
    case undefined:
      return { x: cx, y: up ? pill.y + ISLAND_PILL.height - ISLAND_WINDOW.height : pill.y }
    default: {
      const never: never = dock
      return never
    }
  }
}

/**
 * The pill's place after a drag let the window go at `win`: stuck to `dock`; unstuck — the full pill where the slim
 * one was let go (its centre at `c`); floating — where the window carried it (`up` — the content grew upward).
 */
export function pillAfterDrag(p: { dock: Dock | undefined; wasDocked: boolean; wa: Rect; c: Point; win: Point; up: boolean }): Point {
  const { wa, c } = p
  if (p.dock) return stuckPill(p.dock, wa, c.x, c.y)
  if (p.wasDocked) return { x: Math.round(c.x - ISLAND_PILL.width / 2), y: Math.round(Math.max(wa.y, Math.min(wa.y + wa.height - ISLAND_PILL.height, c.y - ISLAND_PILL.height / 2))) }
  return { x: Math.round(p.win.x + (ISLAND_WINDOW.width - ISLAND_PILL.width) / 2), y: p.up ? p.win.y + ISLAND_WINDOW.height - ISLAND_PILL.height : p.win.y }
}

/** Two layouts differ in what the page draws. */
export const layoutChanged = (a: IslandLayout, b: IslandLayout) => a.up !== b.up || a.dock !== b.dock || a.offset !== b.offset

/** The point is within `margin` of the content `r` (in the window at `b`). */
export const nearContent = (p: Point, b: Point, r: Rect, margin: number): boolean =>
  p.x >= b.x + r.x - margin && p.x <= b.x + r.x + r.width + margin && p.y >= b.y + r.y - margin && p.y <= b.y + r.y + r.height + margin
