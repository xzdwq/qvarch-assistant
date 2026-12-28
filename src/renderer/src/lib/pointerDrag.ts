import { onBeforeUnmount } from 'vue'

/** What a drag does: started (a few px from the press), moved, let go — or given up (Esc, the window left). */
export interface PointerDragHooks {
  start: (e: PointerEvent) => void
  move: (e: PointerEvent) => void
  drop: () => void
  cancel: () => void
  /** What scrolls by itself while the pointer stands at its edge. */
  scrollers?: () => HTMLElement[]
}
/** A press becomes a drag this far from its place, px (nearer — a click). */
const DRAG_FROM = 5
/** The band at a scroller's edge that scrolls it, and how much a frame at most, px. */
const EDGE = 36
const EDGE_STEP = 14

/** How far to scroll along one axis with the pointer at `p` of [from, to). */
function edgeStep(p: number, from: number, to: number): number {
  if (p < from || p > to || to - from < EDGE * 2) return 0
  if (p < from + EDGE) return -Math.ceil(((from + EDGE - p) / EDGE) * EDGE_STEP)
  return p > to - EDGE ? Math.ceil(((p - to + EDGE) / EDGE) * EDGE_STEP) : 0
}
/** Scrolls what the pointer is at the edge of; true — something moved. */
function scrollAtEdge(boxes: HTMLElement[], e: PointerEvent): boolean {
  let moved = false
  for (const el of boxes) {
    const r = el.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) continue
    const { scrollLeft, scrollTop } = el
    el.scrollLeft += edgeStep(e.clientX, r.left, r.right)
    el.scrollTop += edgeStep(e.clientY, r.top, r.bottom)
    moved ||= el.scrollLeft !== scrollLeft || el.scrollTop !== scrollTop
  }
  return moved
}

/**
 * Dragging by the pointer, with no native drag-and-drop: what is dragged is drawn by its owner as it will stand. A press
 * that did not move stays a click; after a drag the click is not told. Esc — given up (and goes no further).
 */
export function usePointerDrag(): (e: PointerEvent, hooks: PointerDragHooks) => void {
  let stop: (() => void) | undefined
  onBeforeUnmount(() => stop?.())
  return (e, hooks) => {
    if (e.button !== 0) return
    stop?.()
    const { clientX: x0, clientY: y0 } = e
    let last = e
    let on = false
    let frame = 0
    const tick = () => {
      if (scrollAtEdge(hooks.scrollers?.() ?? [], last)) hooks.move(last)
      frame = requestAnimationFrame(tick)
    }
    const move = (ev: PointerEvent) => {
      last = ev
      if (!on) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < DRAG_FROM) return
        on = true
        document.body.style.userSelect = 'none'
        document.body.style.cursor = 'grabbing'
        getSelection()?.removeAllRanges()
        hooks.start(ev)
        frame = requestAnimationFrame(tick)
      }
      hooks.move(ev)
    }
    /** All of it taken off; `end` — what the drag comes to. */
    const finish = (end: () => void) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('keydown', key, true)
      cancelAnimationFrame(frame)
      stop = undefined
      if (!on) return
      document.body.style.userSelect = ''
      document.body.style.cursor = ''
      end()
    }
    const cancel = () => finish(hooks.cancel)
    const up = () => {
      if (on) {
        const swallow = (c: MouseEvent) => (c.stopPropagation(), c.preventDefault())
        window.addEventListener('click', swallow, { capture: true, once: true })
        setTimeout(() => window.removeEventListener('click', swallow, true))
      }
      finish(hooks.drop)
    }
    const key = (k: KeyboardEvent) => {
      if (k.key !== 'Escape' || !on) return
      k.preventDefault()
      k.stopPropagation()
      cancel()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('blur', cancel)
    window.addEventListener('keydown', key, true)
    stop = cancel
  }
}
