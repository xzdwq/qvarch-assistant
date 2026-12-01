/**
 * The layer of the app's popovers over the browser's pages. A page is a native view: the window's own page is under
 * it, a menu, a list, a dialog opened over it would be hidden. So what is open over a page is shown in a native
 * view of its own above the pages (as Chrome shows its own popups — a widget of their own over the page): a see-through
 * view inside the main window, in the window's own coordinates as the pages are, exactly the popovers' box — nothing
 * around it, the pointer anywhere else goes to the page or the window. It shows the popovers exactly as they are
 * (their very markup and styles), kept in step; what is done in it (the pointer, the wheel, a list scrolled) is done
 * on the popover itself; the keyboard stays with the window. The pages under it stay live — never put away, never
 * pictured.
 */

/** A box in the window, px. */
export interface PopBox {
  x: number
  y: number
  w: number
  h: number
}

/** The window's styles: its sheets by address, its inline ones by text. */
export interface PopStyles {
  links: string[]
  inline: string[]
}

/** An element of the shown popovers, by its place: the popover's index, then each child's index down to it. */
export type PopPath = number[]

/** What the layer shows now. */
export interface PopFrame {
  /** Each frame's number: what the layer did is told with the frame it saw. */
  seq: number
  /** Where the layer stands in the window: the popovers' box, whole px, nothing around it. */
  box: PopBox
  /** The window's size (the popovers are placed in it). */
  win: { w: number; h: number }
  /** The popovers' markup, each as it is in the window (fields' values written into it). */
  html: string
  /** The window's root and body attributes (the theme, the contrast, the font size). */
  root: { html: Array<[string, string]>; body: Array<[string, string]> }
  /** The window's styles — sent only when they changed (the layer keeps the last). */
  css?: PopStyles
  /** The lists scrolled inside the popovers. */
  scrolls: Array<{ path: PopPath; top: number; left: number }>
  /**
   * The window's field of the popovers that has the typing, its cursor; `seq` — the layer's last focus move the window
   * had done when it made the frame (the layer follows the window's focus only once the window knows all of its own).
   */
  focus?: { path: PopPath; start: number; end: number; seq: number }
}

/** The keys held with a pointer's act. */
export interface PopKeys {
  ctrl: boolean
  shift: boolean
  alt: boolean
  meta: boolean
}
/** The pointer's acts the layer passes on (each done on the popover's own element). */
export const POP_POINTER_EVENTS = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', 'pointermove', 'mousemove'] as const
export type PopPointerEvent = (typeof POP_POINTER_EVENTS)[number]

/** What was done in the layer. */
export type PopInput =
  /** (`path` none — the layer's edge beyond the popovers, its pixel step: the window's own element at that point takes it) */
  | ({ kind: 'pointer'; type: PopPointerEvent; path: PopPath | null; x: number; y: number; button: number; buttons: number; detail: number } & PopKeys)
  /** The pointer over another element (none — it left the layer). */
  | { kind: 'hover'; path: PopPath | null; x: number; y: number }
  | ({ kind: 'wheel'; path: PopPath; x: number; y: number; dx: number; dy: number } & PopKeys)
  | { kind: 'scroll'; path: PopPath; top: number; left: number }
  /**
   * A field edited in the layer — the layer's fields are real (the cursor, the choosing, the clipboard, undo are the
   * field's own): its value, its cursor, a box ticked; `fire` — what the window's field is told (its own input, a
   * change, only the cursor moved).
   */
  | { kind: 'field'; path: PopPath; value?: string; checked?: boolean; start?: number; end?: number; fire: PopFieldFire }
  /**
   * A key in the layer, for the window's own handlers (Enter, Esc, the arrows); `insert` — the text the key would put
   * into the field (a line break in a text area): put there only if no handler of the window took the key.
   */
  | ({ kind: 'key'; type: 'keydown' | 'keyup'; path: PopPath | null; key: string; code: string; repeat: boolean; insert?: string; start?: number; end?: number } & PopKeys)
  /** A field of the layer got the typing (the layer's `seq`-th focus move): the window's field focused too (its focus handlers, Esc's order). */
  | { kind: 'focus'; path: PopPath; seq: number }
  /** A frame drawn (the layer may be shown where it says). */
  | { kind: 'painted'; seq: number }

/** What the window's field is told of an edit in the layer. */
export const POP_FIELD_FIRES = ['input', 'change', 'select'] as const
export type PopFieldFire = (typeof POP_FIELD_FIRES)[number]

/** The mark of a box the layer's markup puts a part of the window's layout in (its place on the screen): not counted in a path. */
export const POP_WRAP = 'data-pop-wrap'

/**
 * The step of the window's px whose screen px are whole: at 125 % — 4 (4 px are 5 screen px), at 150 % — 2, at 100 %
 * or 200 % — 1. A view standing on these steps lands on the screen's pixels exactly — nothing for Chromium to round
 * (its rounding of a view's place is not the window's own: a popover drawn in it would stand a screen pixel aside).
 * A scale with no such step up to 4 — 1.
 */
export function pixelStep(dpr: number): number {
  for (let k = 1; k <= 4; k++) if (Math.abs(k * dpr - Math.round(k * dpr)) < 1e-6) return k
  return 1
}

/**
 * The layer's box: the popovers' boxes together, inside the window, its edges on the window's pixel steps
 * (pixelStep: taken outwards — at 125 % at most 3 px more on a side, nothing at 100 %); what is drawn in it lands on
 * the very screen pixels it has in the window. None — nothing of the popovers shown in the window.
 */
export function popBox(rects: ReadonlyArray<{ left: number; top: number; right: number; bottom: number }>, win: { w: number; h: number }, dpr = 1): PopBox | undefined {
  const shown = rects.filter((r) => r.right > r.left && r.bottom > r.top)
  if (!shown.length) return undefined
  const k = pixelStep(dpr)
  const down = (v: number) => Math.floor(v / k) * k
  const up = (v: number) => Math.ceil(v / k) * k
  const left = Math.max(0, down(Math.min(...shown.map((r) => r.left))))
  const top = Math.max(0, down(Math.min(...shown.map((r) => r.top))))
  const right = Math.min(win.w, up(Math.max(...shown.map((r) => r.right))))
  const bottom = Math.min(win.h, up(Math.max(...shown.map((r) => r.bottom))))
  return right > left && bottom > top ? { x: left, y: top, w: right - left, h: bottom - top } : undefined
}
