/** A page's box (a native view) on the screen's whole pixels. */
export interface RoomBox {
  x: number
  y: number
  w: number
  h: number
}

/** How near a page's edge is to its block's edge to stand on it, px (the block's 1px line, fractions of the zoom). */
const EDGE_SLACK = 1.5
const near = (a: number, b: number) => Math.abs(a - b) <= EDGE_SLACK
/**
 * The corners' radius a page's native view takes: it is drawn over the window, so the rounded block of the layout it
 * is in cannot clip it — where the page reaches one of the block's corners it is rounded itself, as the block inside its
 * line (`radius`); in no corner — square. (A native view has one radius for all its corners.)
 */
export function pageCornerRadius(page: RoomBox, block: RoomBox, radius: number): number {
  const side = near(page.x, block.x) || near(page.x + page.w, block.x + block.w)
  const end = near(page.y, block.y) || near(page.y + page.h, block.y + block.h)
  return side && end ? Math.max(0, radius) : 0
}

/**
 * A box from the window's (fractional) px to a native view's whole ones, kept inside it: its start rounded up, its end
 * down — the page never covers a line of the app's own around it.
 */
export function snapInside(b: RoomBox): { x: number; y: number; width: number; height: number } {
  const x = Math.ceil(b.x - 0.01)
  const y = Math.ceil(b.y - 0.01)
  return { x, y, width: Math.max(1, Math.floor(b.x + b.w + 0.01) - x), height: Math.max(1, Math.floor(b.y + b.h + 0.01) - y) }
}
