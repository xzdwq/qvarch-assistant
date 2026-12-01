/** A page's box (a native view) on the screen's whole pixels. */
export interface RoomBox {
  x: number
  y: number
  w: number
  h: number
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

const meets = (a: RoomBox, b: RoomBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/**
 * A page's box less what of the window's own layout floats over it (the terminal's popped panel). A native page is
 * drawn over the whole window — nothing of the window can stand on it — so it is given only the part left clear: for
 * each box over it, the largest of what is above, below, left or right of that box (a panel along the bottom — the
 * page ends at its top). Covered whole — its height 0.
 */
export function clearOf(page: RoomBox, over: readonly RoomBox[]): RoomBox {
  let b = page
  for (const o of over) {
    if (o.w <= 0 || o.h <= 0 || !meets(b, o)) continue
    const sides: RoomBox[] = [
      { x: b.x, y: b.y, w: b.w, h: o.y - b.y },
      { x: b.x, y: o.y + o.h, w: b.w, h: b.y + b.h - (o.y + o.h) },
      { x: b.x, y: b.y, w: o.x - b.x, h: b.h },
      { x: o.x + o.w, y: b.y, w: b.x + b.w - (o.x + o.w), h: b.h },
    ]
    const area = (s: RoomBox) => Math.max(0, s.w) * Math.max(0, s.h)
    const best = sides.reduce((m, s) => (area(s) > area(m) ? s : m))
    b = area(best) > 0 ? best : { ...b, h: 0 }
  }
  return b
}
