/// <reference lib="dom" />
import { SELECT_LIST_MARK as C } from '../../shared/browser/pageMarks'

/**
 * A select's list while the inspector is on. Chromium draws an open <select>'s list as a window of its own, outside
 * the page: nothing in it can be pointed at — the inspector would frame what lies under it. So while the inspector is
 * on, a click on a select opens this list instead, inside the page, made of its very options (groups as headings):
 * pointing at an item shows its <option>, a click picks it (the select's value set, `input` and `change` told, as
 * the page would hear them). Esc, a click outside, the page scrolled or resized — closed. It looks as Chromium's own
 * list: the system's colours by the select's color-scheme, the select's font, one item lit (the chosen, then the
 * pointed at).
 */
let host: HTMLElement | undefined
let owner: HTMLSelectElement | undefined
/** Each item of the list → the option it stands for. */
let items = new WeakMap<Element, HTMLOptionElement>()
let ac: AbortController | undefined
/** The open list's own listeners (closed — taken off). */
let listAc: AbortController | undefined

/** The option an element of the list stands for (none — not one of its items). */
export const optionOf = (el: Element | null): HTMLOptionElement | undefined => (el ? items.get(el) : undefined)

/** A select that opens a list of choices (not a list box shown open in the page, not disabled). */
const opensList = (el: Element | null): el is HTMLSelectElement => el instanceof HTMLSelectElement && !el.multiple && el.size <= 1 && !el.disabled

/** The inspector on: a click on a select opens the list here. Off: closed, nothing kept. */
export function inspectSelects(on: boolean): void {
  ac?.abort()
  close()
  if (!on) return
  ac = new AbortController()
  addEventListener(
    'mousedown',
    (e) => {
      if (e.button !== 0 || e.altKey || !e.isTrusted) return
      const path = e.composedPath()
      if (host && path.includes(host)) return
      const sel = path.find((n): n is HTMLSelectElement => opensList(n as Element))
      if (!sel) return close()
      // (Chromium's own list opens on this press: not now)
      e.preventDefault()
      e.stopImmediatePropagation()
      if (owner === sel) return close()
      sel.focus()
      open(sel)
    },
    { capture: true, signal: ac.signal },
  )
}

function open(sel: HTMLSelectElement): void {
  close()
  owner = sel
  items = new WeakMap()
  host = document.createElement('div')
  host.setAttribute('data-qa-inspect-select', '')
  host.style.cssText = 'position:fixed;z-index:2147483646;margin:0;padding:0;border:0;background:none'
  // (the system's colours resolve by the select's own scheme, as Chromium's list does)
  const look = getComputedStyle(sel)
  host.style.colorScheme = look.colorScheme
  const root = host.attachShadow({ mode: 'open' })
  const list = document.createElement('div')
  list.style.cssText = `box-sizing:border-box;max-height:50vh;overflow:auto;padding:0;background:${C.bg};border:1px solid ${C.line};color:${C.text};line-height:1.3`
  list.style.fontFamily = look.fontFamily
  list.style.fontSize = look.fontSize
  let chosen: HTMLElement | undefined
  /** The one item lit: the chosen at first, then the one pointed at. */
  let lit: HTMLElement | undefined
  const light = (it: HTMLElement | undefined) => {
    if (lit) Object.assign(lit.style, { background: '', color: lit.dataset.dim ? C.muted : '' })
    lit = it
    if (it) Object.assign(it.style, { background: C.active, color: C.activeText })
  }
  const row = (o: HTMLOptionElement, inGroup: boolean) => {
    const it = document.createElement('div')
    it.textContent = o.label || o.text || ' '
    it.style.cssText = `padding:2px 6px 2px ${inGroup ? 16 : 6}px;white-space:nowrap;cursor:default`
    if (o.disabled) {
      it.dataset.dim = '1'
      it.style.color = C.muted
    } else it.addEventListener('mouseenter', () => light(it))
    it.addEventListener('click', (e) => {
      e.stopPropagation()
      if (!o.disabled) pick(o)
    })
    items.set(it, o)
    if (o.selected) chosen = it
    list.appendChild(it)
  }
  for (const child of sel.children) {
    if (child instanceof HTMLOptionElement) row(child, false)
    else if (child instanceof HTMLOptGroupElement) {
      const h = document.createElement('div')
      h.textContent = child.label
      h.style.cssText = `padding:2px 6px;font-weight:600;color:${C.text};white-space:nowrap`
      list.appendChild(h)
      for (const o of child.querySelectorAll('option')) row(o, true)
    }
  }
  root.appendChild(list)
  ;(document.body ?? document.documentElement).appendChild(host)
  place(sel, list)
  light(chosen)
  chosen?.scrollIntoView({ block: 'nearest' })
  listAc = new AbortController()
  const sig = listAc.signal
  const shut = () => close()
  addEventListener('keydown', (e) => e.key === 'Escape' && (e.preventDefault(), e.stopImmediatePropagation(), close()), { capture: true, signal: sig })
  addEventListener('resize', shut, { signal: sig })
  // (the page scrolled — not the list itself)
  addEventListener('scroll', (e) => e.composedPath()[0] !== list && close(), { capture: true, signal: sig })
}

/** Below the select when there is room, else above it; as wide as it at least. */
function place(sel: HTMLSelectElement, list: HTMLElement): void {
  if (!host) return
  const r = sel.getBoundingClientRect()
  const vh = document.documentElement.clientHeight
  const vw = document.documentElement.clientWidth
  host.style.minWidth = `${r.width}px`
  host.style.left = `${Math.max(0, Math.min(r.left, vw - Math.max(r.width, list.offsetWidth)))}px`
  const h = list.offsetHeight
  host.style.top = `${r.bottom + h <= vh || r.top < h ? r.bottom : r.top - h}px`
}

function pick(o: HTMLOptionElement): void {
  const sel = owner
  close()
  if (!sel || o.selected) return
  o.selected = true
  sel.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
  sel.dispatchEvent(new Event('change', { bubbles: true }))
}

function close(): void {
  listAc?.abort()
  listAc = undefined
  host?.remove()
  host = undefined
  owner = undefined
}
