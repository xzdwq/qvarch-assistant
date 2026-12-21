/**
 * A step of the development pictures (QA_SNAP_STEPS — a JSON file): [{ name, win?: 'main' | 'island', js?, wait?, w?, h? }]
 * and what else it does in its window before the picture.
 */
export interface Step {
  name: string
  win?: 'main' | 'island'
  js?: string
  /** Runs in the first visible browser page (a WebContentsView) — after js. */
  vjs?: string
  /** Real (trusted) input into that page, in order: a click at the centre of a CSS selector, typed text, a key. */
  vinput?: PageInput[]
  /**
   * Files picked in the page as a person does: a real click on `click` (it opens the file window — caught by the
   * protocol, never shown), the files given to it; without `click` — straight into the file field `sel`.
   */
  vfiles?: { click?: string; sel?: string; paths: string[] }
  /** The same real input into the window itself (the app's own fields). */
  minput?: PageInput[]
  /** A mouse moved across the window (x, y → x, y in n steps): every cursor change of the window and its pages is logged. */
  move?: [number, number, number, number, number]
  /**
   * Real strokes drawn with the mouse on the window (after js): the points around the centre of `sel`; held still
   * `hold` ms at the end before the button goes up.
   */
  strokes?: Array<{ sel: string; pts: Array<[number, number]>; hold?: number }>
  /** The js's result saved as <name>.json (not logged): a style dump of the window. */
  save?: boolean
  /**
   * For every element of the window matching `selector`: the element held hovered (as under the mouse — its
   * descendants' `:hover` rules apply too), `js` run with its index (`(i) => …`); the results saved as
   * <name>.hover.json. (A style dump of the hover states.)
   */
  hover?: { selector: string; js: string }
  /** The terminal's popped panel (its own window): its state logged; real input into it; `js` run in its page. */
  panel?: { js?: string; input?: OwnPageInput[] }
  /**
   * The popovers' layer over the pages (main/app/popLayer): its state logged — shown, topmost, its box; `js` run in
   * its page (logged); `at` — an expression in its page giving [x, y]: a real press there; `compare` — its picture
   * against the window's own at its box: the shift that matches best and how far they differ; `input` — real input
   * into the layer, in order (a press at a point of its page, typed text, a key), the layer holding the keyboard.
   */
  layer?: { js?: string; at?: string; compare?: boolean; input?: OwnPageInput[] }
  wait?: number
  w?: number
  h?: number
}
/** Input into the window or its visible page. */
export interface PageInput {
  click?: string
  dbl?: string
  type?: string
  key?: string
  mods?: Array<'control' | 'shift' | 'alt'>
  at?: string
  wait?: number
  hold?: number
}
/** Input into a page of its own (the layer's, the terminal panel's). */
export interface OwnPageInput {
  at?: string
  type?: string
  key?: string
  wheel?: number
  drag?: [number, number]
  wait?: number
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** The centre of the element `pick` gives (a JS expression of `document`), in the page's CSS px; null — none. */
export const centreOf = async (wc: Electron.WebContents, pick: string): Promise<[number, number] | null> =>
  (await wc.executeJavaScript(`(() => { const e = ${pick}; if (!e) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2] })()`)) as [number, number] | null

/** The first element matching a selector, as `centreOf` takes it. */
export const firstOf = (sel: string) => `document.querySelector(${JSON.stringify(sel)})`
