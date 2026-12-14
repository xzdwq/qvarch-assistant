/**
 * A popover kept inside the window once it is shown, whatever placed it: moved in from the edge it crosses (a menu at
 * a point — turned to the other side of its point when there is room there, as a system menu does), and when even the
 * whole window is too small — as tall as the window, its list scrolled. Only the geometry (no DOM).
 */

/** The panel as it stands now (px, the window's coordinates). */
export interface PanelBox {
  left: number
  top: number
  width: number
  height: number
}
/** Where it stands instead; `maxHeight` — the window is too low for it (scrolled inside). */
export interface PanelFit {
  left: number
  top: number
  maxHeight?: number
}

/** The gap kept from the window's edges (px). */
export const POPOVER_MARGIN = 8

/** One axis: its start kept so that [start, start + size] is inside [m, room - m]; `from` — the point it opened at. */
function fitAxis(start: number, size: number, room: number, m: number, from?: number): number {
  if (start >= m && start + size <= room - m) return start
  // (at a point: the other side of it, when it fits there)
  if (from !== undefined && start + size > room - m && from - size >= m) return from - size
  return Math.max(m, Math.min(start, room - m - size))
}

/**
 * The panel's place inside the window (`view`); none — it is inside already. `point` — the point it opened at (a right
 * click): it then turns over the point rather than covering it.
 */
export function fitInView(box: PanelBox, view: { width: number; height: number }, point?: { x: number; y: number }, m = POPOVER_MARGIN): PanelFit | undefined {
  const tooTall = box.height > view.height - 2 * m
  const height = tooTall ? view.height - 2 * m : box.height
  const left = fitAxis(box.left, Math.min(box.width, view.width - 2 * m), view.width, m, point?.x)
  const top = tooTall ? m : fitAxis(box.top, height, view.height, m, point?.y)
  if (!tooTall && left === box.left && top === box.top) return undefined
  return { left, top, ...(tooTall ? { maxHeight: height } : {}) }
}
