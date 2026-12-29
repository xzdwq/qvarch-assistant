import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue'
import { deviceFit, type BrowserTab } from '@shared/browser'
import { pageCornerRadius } from '@shared/browser/pageRoom'
import { WINDOW_BLOCK } from '../../lib/windowBlocks'
import { bLayout, tabs, useOverPages } from '../../lib/browser'
import { usePopMirror } from '../../lib/popMirror'
import { cssZoomOf, pointerTravel } from '../../lib/cssZoom'

type Box = { x: number; y: number; w: number; h: number; radius?: number }
const DEV_H = 'qa.browser.devH'
const DEV_W = 'qa.browser.devW'
const DEV_SIDE = 'qa.browser.devSide'
/** How often the shown pages' boxes are looked at (a box moved without a resize). */
const LAYOUT_POLL_MS = 300

/**
 * Where the pages go: each pane's page box (and its docked tools, its device frame) reported to the main process,
 * which puts the native pages there. The pages are never put away: what of the app opens over them (a menu, a list, a
 * dialog) is shown in the layer above them (lib/popMirror). The window's own blocks (the chat panel, the terminal's
 * panel) stand beside the sections, never over them: a page's box is all its own.
 */
export function usePageLayout(deps: {
  active: () => boolean
  byId: (id?: string) => BrowserTab | undefined
  pageShown: (id?: string) => boolean
  recOpen: Ref<boolean>
  recW: Ref<number>
  tabsPlace: Ref<string>
  tabsWidth: Ref<number>
}) {
  const { byId, pageShown } = deps
  const pageEls = new Map<string, HTMLElement>()
  /** The docked developer tools: their box under the page (its height dragged, remembered). */
  const devEls = new Map<string, HTMLElement>()
  /** Each pane's device area (under its device bar) and where the device's page sits in it. */
  const areaEls = new Map<string, HTMLElement>()
  const devFits = shallowRef<Record<string, Box & { scale: number }>>({})
  // what of the app is over the pages (a menu, a list, a dialog — only over them: a menu beside them needs nothing)
  // is shown in the layer above them; the pages stay live under it
  // (only where a site's page is on the screen — a native view: the start page, an error are the window's own)
  const sitePages = () => bLayout.panes.filter((p) => p.active && pageShown(p.active)).map((p) => pageEls.get(p.id)).filter((el): el is HTMLElement => !!el)
  const { over } = useOverPages(() => [...sitePages(), ...devEls.values()])
  usePopMirror(over)
  let lastSent = ''
  function sendLayout(): void {
    const rects: Array<Box & { id: string; dev?: Box; scale?: number }> = []
    const fits: Record<string, Box & { scale: number }> = {}
    const box = (el: Element): Box => {
      const r = el.getBoundingClientRect()
      return { x: r.left, y: r.top, w: r.width, h: r.height }
    }
    /** A page's box, its corners rounded where it reaches a corner of the window's rounded block it is in. */
    const pageBox = (el: Element): Box => {
      const b = box(el)
      const block = el.closest(`[${WINDOW_BLOCK}]`)
      if (!block) return b
      const cs = getComputedStyle(block)
      // (inside its line: the outer radius less the line)
      const inner = parseFloat(cs.borderBottomLeftRadius) - parseFloat(cs.borderBottomWidth)
      return { ...b, radius: pageCornerRadius(b, box(block), Number.isFinite(inner) ? inner : 0) }
    }
    if (deps.active()) {
      for (const p of bLayout.panes) {
        const el = pageEls.get(p.id)
        if (!el || !p.active || !pageShown(p.active)) continue
        const dv = devEls.get(p.id)
        const devBox = dv && byId(p.active)?.devtools ? pageBox(dv) : undefined
        const dev = devBox && devBox.h >= 1 ? { dev: devBox } : {}
        const device = byId(p.active)?.device
        const area = areaEls.get(p.id)
        if (device && area) {
          // the device mode: the page as big as the device, made smaller to fit
          const a = box(area)
          const fit = deviceFit(device, a)
          // The page (a native view) goes by screen px; the frame drawn under it is inside the app's CSS zoom,
          // which would scale its px once more (at 90% the frame came out smaller and shifted) — undo it.
          const z = (area as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom || 1
          fits[p.id] = { x: (fit.x - a.x) / z, y: (fit.y - a.y) / z, w: fit.w / z, h: fit.h / z, scale: fit.scale }
          rects.push({ id: p.active, x: fit.x, y: fit.y, w: fit.w, h: fit.h, scale: fit.scale, ...dev })
        } else {
          const b = pageBox(el)
          // (squeezed to nothing: nothing of the page to show)
          if (b.h >= 1) rects.push({ id: p.active, ...b, ...dev })
        }
      }
    }
    const fk = JSON.stringify(fits)
    if (fk !== JSON.stringify(devFits.value)) devFits.value = fits
    const key = JSON.stringify(rects.map((r) => [r.id, Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h), r.scale, r.radius, r.dev && [Math.round(r.dev.x), Math.round(r.dev.y), Math.round(r.dev.w), Math.round(r.dev.h), r.dev.radius]]))
    if (key === lastSent) return
    lastSent = key
    window.qa.browserLayout(rects)
  }
  let ro: ResizeObserver | undefined
  let tick: ReturnType<typeof setInterval> | undefined
  /**
   * While the section is shown, the boxes looked at every LAYOUT_POLL_MS: the app's zoom / a panel moving do not
   * always resize the page box itself (it moves — no observer tells of that). Hidden — no pages to place.
   */
  function pollLayout(on: boolean): void {
    clearInterval(tick)
    tick = on ? setInterval(sendLayout, LAYOUT_POLL_MS) : undefined
  }
  onMounted(() => {
    ro = new ResizeObserver(() => requestAnimationFrame(sendLayout))
    window.addEventListener('resize', sendLayout)
    pollLayout(deps.active())
  })
  watch(() => deps.active(), pollLayout)
  onBeforeUnmount(() => {
    ro?.disconnect()
    pollLayout(false)
    window.removeEventListener('resize', sendLayout)
    window.qa.browserLayout([])
  })
  watch(
    () => [deps.active(), bLayout.panes.map((p) => `${p.id}:${p.active}`).join(), tabs.value.map((t) => `${t.id}${t.url}${t.error ? 'e' : ''}${t.devtools ? 'd' : ''}${t.device ? `${t.device.w}x${t.device.h}` : ''}`).join(), deps.recOpen.value, deps.recW.value, deps.tabsPlace.value, deps.tabsWidth.value, bLayout.split],
    () => nextTick(sendLayout),
  )
  function devRef(pid: string, el: unknown): void {
    if (el instanceof HTMLElement) devEls.set(pid, el)
    else devEls.delete(pid)
    void nextTick(sendLayout)
  }
  const devH = ref(Math.min(900, Math.max(120, Number(localStorage.getItem(DEV_H)) || 320)))
  const devW = ref(Math.min(1200, Math.max(240, Number(localStorage.getItem(DEV_W)) || 480)))
  /** Where the developer tools sit: under the page or at its right (remembered). */
  const devSide = ref<'bottom' | 'right'>(localStorage.getItem(DEV_SIDE) === 'right' ? 'right' : 'bottom')
  watch(devSide, (v) => {
    try {
      localStorage.setItem(DEV_SIDE, v)
    } catch {
      // fine
    }
    void nextTick(sendLayout)
  })
  function dragDev(e: PointerEvent): void {
    e.preventDefault()
    // the pane's size is in the section's own px (the window's zoom): the pointer's way and the window's size too
    const d = pointerTravel(e)
    const z = cssZoomOf(e.currentTarget as Element)
    const h0 = devH.value
    const w0 = devW.value
    const right = devSide.value === 'right'
    const move = (ev: PointerEvent) => {
      if (right) devW.value = Math.min(window.innerWidth / z - 300, Math.max(240, w0 - d(ev).x))
      else devH.value = Math.min(window.innerHeight / z - 220, Math.max(120, h0 - d(ev).y))
      sendLayout()
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      document.body.style.cursor = ''
      try {
        localStorage.setItem(DEV_H, String(devH.value))
        localStorage.setItem(DEV_W, String(devW.value))
      } catch {
        // fine
      }
    }
    document.body.style.cursor = right ? 'col-resize' : 'row-resize'
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  /** A box watched for its size (the page's, the device area's): a new one replaces the old. */
  function observed(map: Map<string, HTMLElement>, pid: string, el: unknown): boolean {
    const prev = map.get(pid)
    if (el === prev) return false
    if (prev) ro?.unobserve(prev)
    if (el instanceof HTMLElement) {
      map.set(pid, el)
      ro?.observe(el)
    } else map.delete(pid)
    return true
  }
  function areaRef(pid: string, el: unknown): void {
    if (observed(areaEls, pid, el)) void nextTick(sendLayout)
  }
  function pageRef(pid: string, el: unknown): void {
    observed(pageEls, pid, el)
  }
  return { devFits, devH, devW, devSide, dragDev, devRef, areaRef, pageRef }
}
