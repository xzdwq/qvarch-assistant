import { POP_POINTER_EVENTS, POP_WRAP, type PopFrame, type PopKeys, type PopPath, type PopPointerEvent } from '@shared/popLayer'
import { inField, knowsFocus, takesValue, watchFields } from './fields'
import { morphInto } from './morph'

/**
 * The layer above the browser's pages (shared/popLayer), its own page: shows the window's popovers exactly as they
 * are there — their markup on the window's own styles and theme, at their place in the window — and tells the window
 * what is done to them: the pointer's acts, the hover, the wheel, a list scrolled; its fields are real (pop/fields):
 * typed in here, their edits and keys go to the window's fields. The popover in the window does the rest, and the
 * next frame shows what it became. A frame drawn — said, so the layer is shown only once it is right.
 */
const stage = document.getElementById('stage') as HTMLElement
let frame: PopFrame | undefined
/** The lists the person scrolled here a moment ago (a frame's older place does not pull them back). */
const scrolledAt = new WeakMap<Element, number>()
const SCROLL_HOLD_MS = 400

// (the layer's own ground is see-through: only the popovers show)
const own = document.createElement('style')
own.textContent = 'html,body{background:transparent!important;margin:0!important;overflow:hidden!important}#stage{position:absolute;transform:translateZ(0)}'
document.head.appendChild(own)

/** The window's styles loading (given ahead of any frame when the layer is made ready, or with a frame): no frame drawn before. */
let stylesReady: Promise<void> = Promise.resolve()
window.qa.onPopLayerStyles((css) => void (stylesReady = useStyles(css)))
window.qa.onPopLayerFrame((f) => void draw(f))
watchFields(pathOf)

async function draw(f: PopFrame): Promise<void> {
  frame = f
  if (f.css) stylesReady = useStyles(f.css)
  await stylesReady
  if (frame !== f) return
  setAttrs(document.documentElement, f.root.html)
  setAttrs(document.body, f.root.body)
  // (the stage is the window, the layer its part at the box — on the window's pixel steps, so the view is exactly
  // there on the screen: the popovers, fixed to the window, fall on the very screen pixels they have in it)
  Object.assign(stage.style, { left: `${-f.box.x}px`, top: `${-f.box.y}px`, width: `${f.win.w}px`, height: `${f.win.h}px` })
  morphInto(stage, f.html, {
    takes: takesValue,
    // (a value the window made itself in the field being typed in: the window's cursor with it)
    put: (el) => {
      const c = f.focus
      if (el === document.activeElement && c && knowsFocus(c.seq) && byPath(c.path) === el && 'setSelectionRange' in el) (el as HTMLInputElement).setSelectionRange(c.start, c.end)
    },
  })
  // (the window's typing is in a field of the popovers: that field here takes it, the cursor where it is there)
  const typing = f.focus && knowsFocus(f.focus.seq) ? byPath(f.focus.path) : null
  if (typing instanceof HTMLElement && document.activeElement !== typing) {
    typing.focus({ preventScroll: true })
    if ('setSelectionRange' in typing && f.focus) (typing as HTMLInputElement).setSelectionRange(f.focus.start, f.focus.end)
  }
  const now = performance.now()
  for (const s of f.scrolls) {
    const el = byPath(s.path)
    if (!el || now - (scrolledAt.get(el) ?? -Infinity) < SCROLL_HOLD_MS) continue
    el.scrollTop = s.top
    el.scrollLeft = s.left
  }
  requestAnimationFrame(() => requestAnimationFrame(() => frame === f && window.qa.popLayerInput({ kind: 'painted', seq: f.seq })))
}

/** The window's styles here (its sheets loaded before the frame is drawn — no frame without them). */
let styleEls: HTMLElement[] = []
function useStyles(css: NonNullable<PopFrame['css']>): Promise<void> {
  for (const el of styleEls) el.remove()
  const loads: Array<Promise<void>> = []
  styleEls = [
    ...css.links.map((href) => {
      const l = document.createElement('link')
      l.rel = 'stylesheet'
      l.href = href
      loads.push(new Promise((done) => ((l.onload = () => done()), (l.onerror = () => done()))))
      return l
    }),
    ...css.inline.map((text) => {
      const s = document.createElement('style')
      s.textContent = text
      return s
    }),
  ]
  // (ours after them: the ground stays see-through)
  document.head.prepend(...styleEls)
  return Promise.all(loads).then(() => undefined)
}
function setAttrs(el: Element, attrs: Array<[string, string]>): void {
  for (const a of [...el.attributes]) if (!attrs.some(([n]) => n === a.name)) el.removeAttribute(a.name)
  for (const [n, v] of attrs) if (el.getAttribute(n) !== v) el.setAttribute(n, v)
}

// ---------- where an element is: the popover's index, then each child's ----------
/** The popovers in the stage (a part of the layout comes in a box of its own: the part itself counts). */
const roots = (): Element[] => [...stage.children].map((c) => (c.hasAttribute(POP_WRAP) ? (c.firstElementChild ?? c) : c))
function pathOf(t: EventTarget | null): PopPath | null {
  if (!(t instanceof Element)) return null
  const list = roots()
  const path: number[] = []
  for (let el: Element | null = t; el && el !== stage; el = el.parentElement) {
    const i = list.indexOf(el)
    if (i >= 0) return [i, ...path]
    const parent: Element | null = el.parentElement
    if (!parent) return null
    path.unshift([...parent.children].indexOf(el))
  }
  return null
}
function byPath(path: PopPath): Element | null {
  let el: Element | null = roots()[path[0]] ?? null
  for (const i of path.slice(1)) el = el?.children[i] ?? null
  return el
}

// ---------- what is done here, told to the window ----------
const keys = (e: MouseEvent): PopKeys => ({ ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey, meta: e.metaKey })
/** A point here as the window's. */
const at = (e: MouseEvent) => ({ x: e.clientX + (frame?.box.x ?? 0), y: e.clientY + (frame?.box.y ?? 0) })
let moveQueued: MouseEvent | undefined
for (const type of POP_POINTER_EVENTS) {
  document.addEventListener(
    type,
    (e) => {
      const me = e as MouseEvent
      // (no text of the popover picked here, no menu of the layer's own; a field's press is its own — the cursor put)
      if ((type === 'mousedown' && !inField(e.target)) || type === 'contextmenu') e.preventDefault()
      if (type === 'pointermove' || type === 'mousemove') return queueMove(me)
      tell(type, me)
    },
    true,
  )
}
/**
 * The element pressed: held till the button goes up — every move and the release go to it, wherever the pointer is
 * (as a pointer captured: a panel's head dragged far past itself); the press is the layer's, so it gets them all.
 */
let held: { path: PopPath | null; at: { x: number; y: number }; screen: { x: number; y: number } } | undefined
function tell(type: PopPointerEvent, e: MouseEvent): void {
  // (none — the edge of the layer beyond the popovers: the window's element at that point takes it)
  let path = pathOf(e.target)
  let where = at(e)
  if (type === 'pointerdown') held = { path, at: where, screen: { x: e.screenX, y: e.screenY } }
  else if (held && (e.buttons || type === 'pointerup' || type === 'mouseup')) {
    // (held: the point by how far the pointer went on the screen since the press — the layer itself may be moving
    // with what is dragged, its own place is not to be counted on meanwhile)
    path = held.path
    where = { x: held.at.x + e.screenX - held.screen.x, y: held.at.y + e.screenY - held.screen.y }
  }
  window.qa.popLayerInput({ kind: 'pointer', type, path, ...where, button: e.button, buttons: e.buttons, detail: e.detail, ...keys(e) })
  if (type === 'mouseup') held = undefined
}
/** Moves: once a frame (a fast pointer does not flood the window). */
function queueMove(e: MouseEvent): void {
  const first = !moveQueued
  moveQueued = e
  if (!first) return
  requestAnimationFrame(() => {
    const m = moveQueued
    moveQueued = undefined
    if (!m) return
    tell('pointermove', m)
    tell('mousemove', m)
  })
}
let hoverPath = ''
document.addEventListener('mouseover', (e) => {
  const path = pathOf(e.target)
  const key = JSON.stringify(path)
  if (key === hoverPath) return
  hoverPath = key
  window.qa.popLayerInput({ kind: 'hover', path, ...at(e) })
})
document.documentElement.addEventListener('mouseleave', (e) => {
  hoverPath = 'null'
  window.qa.popLayerInput({ kind: 'hover', path: null, ...at(e) })
})
document.addEventListener(
  'wheel',
  (e) => {
    const path = pathOf(e.target)
    if (path) window.qa.popLayerInput({ kind: 'wheel', path, ...at(e), dx: e.deltaX, dy: e.deltaY, ...keys(e) })
  },
  { passive: true },
)
document.addEventListener(
  'scroll',
  (e) => {
    const el = e.target
    if (!(el instanceof Element)) return
    scrolledAt.set(el, performance.now())
    const path = pathOf(el)
    if (path) window.qa.popLayerInput({ kind: 'scroll', path, top: el.scrollTop, left: el.scrollLeft })
  },
  true,
)
