import { ref, type Ref } from 'vue'
import type { Bookmark, BrowserEvents } from '@shared/browser'
import { findBookmark, moveBookmark } from '@shared/browser/bookmarkTree'
import { bookmarks } from '../../lib/browser'

/** Where a dragged bookmark goes: into a folder, or a place in the bar (its mark beside a bookmark). */
type BmDrop = { into: string } | { at: number; mark: string; side: 'before' | 'after' }

/**
 * Bookmarks dragged with the pointer along the bar: their place; onto a folder (its middle) — into it (at its end).
 * A click — opened (a folder — its menu). A folder popup's bookmark dragged out over the bar — taken the same way.
 */
export function useBookmarkDrag(deps: { bmDrag: Ref<string | undefined>; openBm: (b: Bookmark, e: MouseEvent) => void; saveBms: (list: Bookmark[]) => void }) {
  const { bmDrag } = deps
  const bmGhost = ref<{ x: number; y: number; title: string }>()
  const bmDrop = ref<BmDrop>()
  function onBmDown(e: PointerEvent, b: Bookmark): void {
    if (e.button !== 0) return
    const x0 = e.clientX
    const y0 = e.clientY
    const el = e.currentTarget as HTMLElement
    let moved = false
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return
      moved = true
      bmDrag.value = b.id
      bmGhost.value = { x: ev.clientX, y: ev.clientY, title: b.title }
      bmDrop.value = dropAt(ev.clientX, ev.clientY, b)
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      const d = bmDrop.value
      bmDrag.value = undefined
      bmGhost.value = undefined
      bmDrop.value = undefined
      // (a click: when it was pressed goes with it — a folder's menu tells the press that closed it)
      if (!moved) return deps.openBm(b, { currentTarget: el, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, button: ev.button, timeStamp: e.timeStamp } as unknown as MouseEvent)
      if (d) moveBm(b, d)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  /** What is under the pointer: a folder to go into, or a place in the bar. */
  function dropAt(x: number, y: number, b: Bookmark): BmDrop | undefined {
    const el = document.elementFromPoint(x, y) as HTMLElement | null
    const target = el?.closest<HTMLElement>('[data-bm]')
    if (target) {
      const id = target.dataset.bm!
      if (id === b.id) return undefined
      const t = findBookmark(bookmarks.value, (x) => x.id === id)
      const r = target.getBoundingClientRect()
      // along the bar: left-right
      const pos = (x - r.left) / r.width
      if (t?.children && pos > 0.25 && pos < 0.75) return { into: id }
      const idx = bookmarks.value.findIndex((x) => x.id === id)
      return { at: pos < 0.5 ? idx : idx + 1, mark: id, side: pos < 0.5 ? 'before' : 'after' }
    }
    if (el?.closest('.bbar')) return { at: bookmarks.value.length, mark: '', side: 'after' }
    return undefined
  }
  function moveBm(b: Bookmark, d: BmDrop): void {
    const list = bookmarks.value
    const next = moveBookmark(list, b.id, 'into' in d ? { into: d.into } : { at: d.at })
    if (next !== list) deps.saveBms(next)
  }
  /**
   * A bookmark dragged out of a folder's popup (main/browser/folderPopup) over the window: the bar marks its place as
   * for its own; let go — it goes there (none under the pointer — it stays where it was).
   */
  function onFolderDrag(p: BrowserEvents['folderDrag']): void {
    const b = findBookmark(bookmarks.value, (x) => x.id === p.id)
    const d = b && p.at ? dropAt(p.at.x, p.at.y, b) : undefined
    if (p.drop) {
      bmGhost.value = undefined
      bmDrop.value = undefined
      if (b && d) moveBm(b, d)
      return
    }
    bmDrop.value = d
    bmGhost.value = b && p.at ? { x: p.at.x, y: p.at.y, title: b.title } : undefined
  }
  /** A bookmark's mark while one is dragged: «into» it, or the drop's place before / after it. */
  const dropCls = (id: string) => {
    const d = bmDrop.value
    if (!d) return ''
    if ('into' in d) return d.into === id ? 'dropin' : ''
    return d.mark === id ? `drop-${d.side}` : ''
  }
  return { bmGhost, onBmDown, onFolderDrag, dropCls }
}
