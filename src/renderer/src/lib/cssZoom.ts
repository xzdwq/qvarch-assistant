/**
 * The app's scale is CSS `zoom` on its areas (<main>, the agent panel, the terminal dock). Inside them the pointer
 * (clientX / clientY) and getBoundingClientRect() come in window px, while sizes, offsets, scroll and the styles
 * set from code are the element's own (layout) px. Pointer maths meets the layout only through these helpers.
 */

type PointerLike = { clientX: number; clientY: number }

/** The CSS zoom an element is drawn at (1 outside any). */
export function cssZoomOf(el: Element | null | undefined): number {
  return (el as (Element & { currentCSSZoom?: number }) | null | undefined)?.currentCSSZoom || 1
}

/**
 * The zoom of the element's ancestors only (its own left out): for a widget that maps the pointer by its own measures
 * (xterm, force-graph) and so undoes the zoom on itself (`zoom: 1 / z`) to draw at the screen's own px.
 */
export function ancestorsZoom(el: HTMLElement): number {
  return cssZoomOf(el.parentElement)
}

/** A pointer's place inside an element: its own px from the element's top-left corner. */
export function pointIn(el: Element, e: PointerLike): { x: number; y: number } {
  const r = el.getBoundingClientRect()
  const z = cssZoomOf(el)
  return { x: (e.clientX - r.left) / z, y: (e.clientY - r.top) / z }
}

/**
 * The pointer's way from a press, in the own px of the element pressed (a grip, an edge): `d(ev)` — how far it went
 * along x and y. For drags that resize or move something laid out in that element's px.
 */
export function pointerTravel(e: PointerEvent | MouseEvent): (ev: PointerLike) => { x: number; y: number } {
  const z = cssZoomOf(e.currentTarget as Element | null)
  const { clientX: x0, clientY: y0 } = e
  return (ev) => ({ x: (ev.clientX - x0) / z, y: (ev.clientY - y0) / z })
}
