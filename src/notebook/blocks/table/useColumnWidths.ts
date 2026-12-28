import type { Ref } from 'vue'
import type { TableModel } from './model'
import { cssZoomOf, pointerTravel } from '@renderer/lib/cssZoom'

/** A column's width as it may be dragged, px. */
const WIDTH = { min: 60, max: 900 } as const
/** A column «by the content» in a table of fixed widths, not measured. */
const PLAIN_WIDTH = 160
const inBounds = (w: number) => Math.max(WIDTH.min, Math.min(WIDTH.max, Math.round(w)))

/**
 * A column's width: its right edge dragged (the first drag fixes every column at its width now — the others must
 * not jump), a double click — back to «by the content». A group's edge — all its columns, each by its part.
 */
export function useColumnWidths(t: Ref<TableModel>, save: (now?: boolean) => void, tableEl: Ref<HTMLTableElement | undefined>) {
  const fixed = () => !!t.value.widths?.some((w) => w > 0)
  /** The columns' widths now, in the table's own px (a rect is in window px: the window's zoom taken out); a merged head — its columns even. */
  function shownWidths(): number[] {
    const out = t.value.head.map(() => PLAIN_WIDTH)
    for (const th of tableEl.value?.querySelectorAll<HTMLTableCellElement>('thead th[data-col]') ?? []) {
      const c = Number(th.dataset.col)
      const w = Math.round(th.getBoundingClientRect().width / cssZoomOf(th) / th.colSpan)
      for (let i = 0; i < th.colSpan; i++) out[c + i] = w
    }
    return out
  }
  /** The right edge of columns [c, c + cs) dragged. */
  function dragWidth(c: number, cs: number, e: PointerEvent): void {
    e.preventDefault()
    if (!fixed()) t.value.widths = shownWidths()
    const start = t.value.widths!.slice(c, c + cs).map((w) => w || PLAIN_WIDTH)
    const total = start.reduce((a, w) => a + w, 0)
    const d = pointerTravel(e)
    const move = (ev: PointerEvent) => {
      const k = Math.max(0, total + d(ev).x) / total
      start.forEach((w, i) => (t.value.widths![c + i] = inBounds(w * k)))
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      document.body.style.cursor = ''
      save(true)
    }
    document.body.style.cursor = 'col-resize'
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  function autoWidth(c: number, cs: number): void {
    if (!t.value.widths) return
    for (let i = c; i < c + cs; i++) t.value.widths[i] = 0
    // (columns «by the content» in a fixed table: as wide as they are now)
    if (!fixed()) t.value.widths = undefined
    else t.value.widths.splice(c, cs, ...shownWidths().slice(c, c + cs))
    save(true)
  }
  return { fixed, dragWidth, autoWidth }
}
