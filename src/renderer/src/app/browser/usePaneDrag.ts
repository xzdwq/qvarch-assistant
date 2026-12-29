import { ref, type Ref } from 'vue'
import { addToGroup, dragTabTo, dropIndex, groupOf, isPinned, middleItem, type DropItem, type DropPoint, type TabFlow } from '@shared/browser'
import { bLayout, moveTab, splitWith, type BPane } from '../../lib/browser'
import { pointerTravel, pointIn } from '../../lib/cssZoom'

/** A drawn item of a pane's tabs, its box in the list. */
type DrawnItem = DropItem & { el: HTMLElement }
const drawnItem = (el: HTMLElement): DrawnItem => ({ el, x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight, span: Number(el.dataset.span ?? 1) })
/** The box is under the point (window px). */
const holds = (el: Element, x: number, y: number): boolean => {
  const r = el.getBoundingClientRect()
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
}

/**
 * The panes by the pointer: the split's width dragged; tabs dragged — along a row or a column, the order (into a group's middle —
 * into the group, out of it — out); onto the middle of a grouped tab or a folded group, into that group (tabs with
 * no group are only ordered: a group is made by the menu); onto the other pane's tabs, moved there; onto a page's
 * edge, a split; onto the other pane, moved into it.
 */
export function usePaneDrag(deps: { flow: Ref<TabFlow>; show: (pi: number, id: string) => void; focusPage: (id: string) => void; heldOpen: Ref<string | undefined>; openGroupOf: (p: BPane) => string | undefined }) {
  /** The panes' box (its panes found under the pointer). */
  const panesEl = ref<HTMLElement>()
  const tabDrag = ref<{ pane: number; id: string; x: number; y: number }>()
  /** Where a dragged tab would go: a side of the page (a split), or the other pane. */
  const zone = ref<{ pane: number; side: 'left' | 'right' | 'here' }>()
  /** The group the dragged tab would join (in its pane), and the tab of it under the pointer (an open group's). */
  const groupDrop = ref<{ tab?: string; group: string }>()
  function onSplitResize(e: PointerEvent): void {
    const d = pointerTravel(e)
    const s0 = bLayout.split
    const w = panesEl.value?.clientWidth ?? 1000
    const move = (ev: PointerEvent) => (bLayout.split = Math.min(0.8, Math.max(0.2, s0 + d(ev).x / w)))
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      document.body.style.cursor = ''
    }
    document.body.style.cursor = 'col-resize'
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  let dragged = false
  function onTabDown(e: PointerEvent, pi: number, id: string): void {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return
    const x0 = e.clientX
    const y0 = e.clientY
    let from = pi
    const move = (ev: PointerEvent) => {
      if (!tabDrag.value) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return
        tabDrag.value = { pane: from, id, x: ev.clientX, y: ev.clientY }
        document.body.style.cursor = 'grabbing'
        // its open group stays open while it is dragged (out of it too: nothing folds under the pointer)
        const p = bLayout.panes[from]
        const open = deps.openGroupOf(p)
        deps.heldOpen.value = open && groupOf(p, id)?.id === open ? open : undefined
      }
      tabDrag.value.x = ev.clientX
      tabDrag.value.y = ev.clientY
      from = dragOver(from, id, ev.clientX, ev.clientY)
      tabDrag.value.pane = from
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      document.body.style.cursor = ''
      if (!tabDrag.value) return
      dragged = true
      setTimeout(() => (dragged = false))
      const z = zone.value
      const g = groupDrop.value
      tabDrag.value = undefined
      zone.value = undefined
      groupDrop.value = undefined
      deps.heldOpen.value = undefined
      const p = bLayout.panes[from]
      if (g && p) addToGroup(p, id, g.group)
      if (!z) return
      if (z.side === 'here') moveTab(from, id, z.pane, bLayout.panes[z.pane].tabs.length)
      else splitWith(from, id, z.side)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  /**
   * The dragged tab over the middle of a tab of another group or of a folded group (`at` — in the list): dropped
   * there, it goes into that group (pinned tabs take no part). True — it is over one such middle.
   */
  function intoGroup(p: BPane, id: string, items: DrawnItem[], at: DropPoint, listWidth: number): boolean {
    if (isPinned(p, id)) return false
    const hit = middleItem(items, at, deps.flow.value, listWidth)?.el
    if (!hit) return false
    const tab = hit.dataset.id
    // a tab's group (none — only the order changes there), or the folded group's head
    const group = tab ? groupOf(p, tab)?.id : hit.dataset.folded !== undefined ? hit.dataset.group : undefined
    // (its own group — only the order changes there)
    if (group && groupOf(p, id)?.id !== group) groupDrop.value = { tab, group }
    return !!groupDrop.value
  }
  /** The tab dragged over (x, y): the order in its tabs, a move to the other pane's, a drop zone. Its pane now. */
  function dragOver(from: number, id: string, x: number, y: number): number {
    zone.value = undefined
    groupDrop.value = undefined
    const panes = [...(panesEl.value?.querySelectorAll<HTMLElement>(':scope > .pane') ?? [])]
    const pi = panes.findIndex((el) => holds(el, x, y))
    if (pi < 0) return from
    const el = panes[pi]
    if (holds(el.querySelector('.tbar')!, x, y)) {
      const list = el.querySelector<HTMLElement>('.tlist')
      if (!list) return from
      const pt = pointIn(list, { clientX: x, clientY: y })
      const p = bLayout.panes[pi]
      // the strip's items (a folded group stands for all its tabs: data-span), the dragged tab left out
      const items = [...list.querySelectorAll<HTMLElement>(':scope > .sitem')].filter((it) => it.dataset.id !== id).map(drawnItem)
      if (pi === from && intoGroup(p, id, items, pt, list.offsetWidth)) return from
      const at = dropIndex(items, pt, deps.flow.value, list.offsetWidth)
      if (pi === from) {
        dragTabTo(p, id, at)
        return from
      }
      const before = bLayout.panes.length
      moveTab(from, id, pi, at)
      return bLayout.panes.length < before && from < pi ? pi - 1 : pi
    }
    if (bLayout.panes.length === 1) {
      if (bLayout.panes[0].tabs.length < 2) return from
      // (the page's part of the pane: a column of tabs stands beside it)
      const r = el.querySelector('.pbody')!.getBoundingClientRect()
      if (x < r.left + r.width * 0.3) zone.value = { pane: pi, side: 'left' }
      else if (x > r.right - r.width * 0.3) zone.value = { pane: pi, side: 'right' }
    } else if (pi !== from) zone.value = { pane: pi, side: 'here' }
    return from
  }
  /** A tab clicked: shown, its page takes the keyboard (a selection made before is ready to copy again). */
  function onTabClick(pi: number, id: string): void {
    if (dragged) return
    deps.show(pi, id)
    deps.focusPage(id)
  }
  return { panesEl, tabDrag, zone, groupDrop, onSplitResize, onTabDown, onTabClick }
}
