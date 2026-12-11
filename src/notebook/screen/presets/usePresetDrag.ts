import { ref } from 'vue'
import type { PresetItem } from '@nb/commands/notePresets'
import { PresetDropMark, presetDropAt, type PresetDrop } from '@nb/editor/presets/presetDrop'

/**
 * Pressing a template's button: a press without moving — a click (put in at the cursor); moved — dragged: over the
 * panel's list an item goes to another place in it (a line shows the gap), over a note — into it where dropped (a
 * line between lines, a caret for words). Esc — nothing.
 */

/** What is pressed: the items it puts in, its name for the ghost; an item of the list — its id (it can be moved). */
export interface PresetGrab {
  items: readonly PresetItem[]
  label: string
  itemId?: string
}
export interface PresetDragHandlers {
  /** The panel's list (its items carry `data-preset-item`). */
  list(): HTMLElement | undefined
  click(g: PresetGrab): void
  reorder(itemId: string, gap: number): void
  drop(g: PresetGrab, d: PresetDrop): void
}
/** How far the pointer moves before a press is a drag, px. */
const DRAG_FROM = 4

export function usePresetDrag(h: PresetDragHandlers) {
  /** The gap of the list an item being moved would go to (shown by the list). */
  const listGap = ref<number>()
  /** The item being dragged. */
  const dragged = ref<string>()

  /** The gap of the list under `y` (by the items' middles). */
  function gapIn(list: HTMLElement, y: number): number {
    const els = [...list.querySelectorAll<HTMLElement>('[data-preset-item]')]
    const i = els.findIndex((el) => {
      const r = el.getBoundingClientRect()
      return y < (r.top + r.bottom) / 2
    })
    return i < 0 ? els.length : i
  }
  const over = (el: HTMLElement | undefined, x: number, y: number) => {
    const r = el?.getBoundingClientRect()
    return !!r && x >= r.left - 8 && x <= r.right + 8 && y >= r.top && y <= r.bottom
  }

  function press(e: PointerEvent, g: PresetGrab): void {
    if (e.button !== 0) return
    const x0 = e.clientX
    const y0 = e.clientY
    const inline = g.items.length > 0 && g.items.every((i) => i.kind === 'word')
    let ghost: HTMLElement | undefined
    let mark: PresetDropMark | undefined
    let drop: PresetDrop | undefined
    const move = (ev: PointerEvent) => {
      if (!ghost) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < DRAG_FROM) return
        ghost = document.createElement('div')
        ghost.className = 'cm-comp-ghost'
        ghost.textContent = g.label
        document.body.append(ghost)
        mark = new PresetDropMark()
        dragged.value = g.itemId
      }
      ghost.style.left = `${ev.clientX + 14}px`
      ghost.style.top = `${ev.clientY + 10}px`
      const list = h.list()
      const inList = g.itemId !== undefined && list && over(list, ev.clientX, ev.clientY)
      listGap.value = inList ? gapIn(list, ev.clientY) : undefined
      drop = inList ? undefined : presetDropAt(ev.clientX, ev.clientY, inline)
      mark!.show(drop)
    }
    const end = (act: boolean) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('keydown', esc, true)
      ghost?.remove()
      mark?.remove()
      const gap = listGap.value
      listGap.value = undefined
      dragged.value = undefined
      if (!act) return
      if (!ghost) return h.click(g)
      if (gap !== undefined && g.itemId) return h.reorder(g.itemId, gap)
      if (drop) h.drop(g, drop)
    }
    const up = () => end(true)
    const esc = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return
      ev.stopPropagation()
      end(false)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('keydown', esc, true)
  }
  return { press, listGap, dragged }
}
