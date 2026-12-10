import { ref, type Ref } from 'vue'
import type { Bookmark } from '@shared/browser'
import type { BookmarkPlace } from '@shared/browser/bookmarkTree'

/** A row's mark while one is dragged over it: before / after it, or into it (a folder). */
export type DropMark = { id: string; side: 'before' | 'after' | 'into' }
/** The list scrolled by itself when the pointer is this near its top / bottom while dragging, by this much a move. */
const EDGE_PX = 24
const EDGE_STEP = 10

/**
 * Rows of a folder's popup dragged with the pointer: before / after another row — their place in the folder shown;
 * onto a folder's middle — into it; onto the head (back) — into the folder above; out of the window — told on (the
 * bookmarks bar takes it). A press without moving — a click.
 */
export function useFolderDrag(deps: {
  list: Ref<HTMLElement | undefined>
  /** The folder shown and the one above it (none — the opened folder itself is shown). */
  here: () => Bookmark | undefined
  parentId: () => string | undefined
  moved: (id: string, place: BookmarkPlace) => void
  /** A row dragged out of the window: the pointer's screen point (none — back inside), `drop` — let go there. */
  out: (id: string, screen?: { x: number; y: number }, drop?: boolean) => void
}) {
  const dragging = ref<string>()
  const mark = ref<DropMark>()
  /** A drag just ended: the click that follows its release is not a click on the row. */
  let justDragged = false

  function onRowDown(e: PointerEvent, b: Bookmark): void {
    if (e.button !== 0) return
    const x0 = e.clientX
    const y0 = e.clientY
    let moved = false
    /** The pointer is outside the window (the press holds it: its moves still come here). */
    let outside = false
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return
      moved = true
      dragging.value = b.id
      const nowOut = isOutside(ev)
      if (nowOut) {
        mark.value = undefined
        deps.out(b.id, { x: ev.screenX, y: ev.screenY })
      } else {
        if (outside) deps.out(b.id)
        scrollNearEdge(ev.clientY)
        mark.value = markAt(ev.clientX, ev.clientY, b)
      }
      outside = nowOut
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      const m = mark.value
      dragging.value = undefined
      mark.value = undefined
      if (!moved) return
      justDragged = true
      setTimeout(() => (justDragged = false), 0)
      // (let go outside: wherever it lands takes it — the bar, or nothing)
      if (isOutside(ev)) return deps.out(b.id, { x: ev.screenX, y: ev.screenY }, true)
      const place = m && placeOf(m)
      if (place) deps.moved(b.id, place)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const isOutside = (e: PointerEvent) => e.clientX < 0 || e.clientY < 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight
  function scrollNearEdge(y: number): void {
    const l = deps.list.value
    if (!l) return
    const r = l.getBoundingClientRect()
    if (y < r.top + EDGE_PX) l.scrollTop -= EDGE_STEP
    else if (y > r.bottom - EDGE_PX) l.scrollTop += EDGE_STEP
  }
  function markAt(x: number, y: number, b: Bookmark): DropMark | undefined {
    const el = document.elementFromPoint(x, y) as HTMLElement | null
    if (el?.closest('[data-back]')) return deps.parentId() ? { id: '', side: 'into' } : undefined
    const row = el?.closest<HTMLElement>('[data-id]')
    const id = row?.dataset.id
    if (!row || !id || id === b.id) return undefined
    const r = row.getBoundingClientRect()
    const pos = (y - r.top) / r.height
    const folder = !!deps.here()?.children?.find((c) => c.id === id)?.children
    if (folder && pos > 0.25 && pos < 0.75) return { id, side: 'into' }
    return { id, side: pos < 0.5 ? 'before' : 'after' }
  }
  /** A mark as the place the row goes to ('' into — the folder above the one shown). */
  function placeOf(m: DropMark): BookmarkPlace | undefined {
    const here = deps.here()
    if (!here) return undefined
    if (m.side === 'into') {
      const into = m.id || deps.parentId()
      return into ? { into } : undefined
    }
    const idx = (here.children ?? []).findIndex((c) => c.id === m.id)
    return idx < 0 ? undefined : { folder: here.id, at: m.side === 'before' ? idx : idx + 1 }
  }
  /** The row's classes while dragging: the one dragged, the mark on the one under the pointer. */
  const rowCls = (id: string) => ({ dragging: dragging.value === id, [`drop-${mark.value?.side}`]: !!mark.value && mark.value.id === id })
  return { dragging, mark, onRowDown, rowCls, wasDrag: () => justDragged }
}
