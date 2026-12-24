import { onBeforeUnmount, watch, type Ref } from 'vue'
import { POP_WRAP, popBox, type PopFrame, type PopInput, type PopPath, type PopStyles } from '@shared/popLayer'
import { POP_MIRROR } from './browser'
import { applyFieldEdit, applyKey } from './popFields'
import { themeVersion } from './themeSignal'

/**
 * The window's side of the layer above the browser's pages (shared/popLayer): the popovers over a page are sent to
 * the layer as they are — their markup with the fields' values, the lists' scroll, the window's styles and theme —
 * again whenever anything in them changes (once a frame at most); what is done in the layer is done here on the
 * popover's own element (the pointer's acts, the hover, the wheel, a list scrolled), so every popover works as it
 * always does and knows nothing of the layer.
 */
export function usePopMirror(over: Readonly<Ref<HTMLElement[]>>) {
  let roots: HTMLElement[] = []
  /** The popovers as the layer's frame has them (its paths count from these). */
  let sent: HTMLElement[] = []
  let seq = 0
  /** The layer's last focus move done here (told back with each frame). */
  let layerFocusSeq = 0
  let raf = 0
  let shownAny = false
  // the layer made ready now, with the window's styles — the first popover over a page is drawn there at once
  const css0 = stylesNow()
  let cssKey = stylesKey(css0)
  window.qa.popLayerPrepare(css0)
  const mo = new MutationObserver(() => schedule())
  /** An element's place, to half a px (what moved — what the layer has to show anew). */
  const placeOf = (el: Element) => {
    const b = el.getBoundingClientRect()
    return [b.left, b.top, b.width, b.height].map((v) => Math.round(v * 2) / 2).join(',')
  }
  // a popover moved with nothing in it changed (a menu following its button): looked at each frame
  let watchRaf = 0
  let lastPlaces = ''
  function watchPlaces(): void {
    watchRaf = 0
    if (!roots.length) return
    const now = roots.map(placeOf).join('|')
    if (now !== lastPlaces) {
      lastPlaces = now
      schedule()
    }
    watchRaf = requestAnimationFrame(watchPlaces)
  }
  const schedule = () => (raf ||= requestAnimationFrame(send))
  const inRoots = (t: EventTarget | null) => t instanceof Node && roots.some((r) => r.contains(t))
  const onChange = (e: Event) => inRoots(e.target) && schedule()
  const onCaret = () => inRoots(document.activeElement) && schedule()
  /** The field of the popovers that has the typing, and its cursor. */
  function focusOf(live: HTMLElement[]): Pick<PopFrame, 'focus'> {
    const el = document.activeElement
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || el.selectionStart === null) return {}
    const i = live.findIndex((r) => r.contains(el))
    if (i < 0) return {}
    const path: PopPath = [i]
    for (let n: Element = el; n !== live[i]; n = n.parentElement!) path.splice(1, 0, [...n.parentElement!.children].indexOf(n))
    return { focus: { path, start: el.selectionStart, end: el.selectionEnd ?? el.selectionStart, seq: layerFocusSeq } }
  }

  watch(
    over,
    (els) => {
      roots = els
      mo.disconnect()
      for (const r of roots) mo.observe(r, { subtree: true, childList: true, attributes: true, characterData: true })
      schedule()
      if (roots.length && !watchRaf) watchRaf = requestAnimationFrame(watchPlaces)
    },
    { immediate: true },
  )
  // (the theme is on the window's root, outside the popovers: an open one is sent again with the new colours)
  watch(themeVersion, schedule)
  window.addEventListener('input', onChange, true)
  window.addEventListener('change', onChange, true)
  window.addEventListener('scroll', onChange, true)
  window.addEventListener('resize', schedule)
  // (the cursor moved in a field of a popover: the layer draws it where it is)
  document.addEventListener('selectionchange', onCaret)
  window.addEventListener('focusin', onChange, true)
  window.addEventListener('focusout', onChange, true)
  const offInput = window.qa.onPopLayerInput(act)
  onBeforeUnmount(() => {
    mo.disconnect()
    cancelAnimationFrame(raf)
    cancelAnimationFrame(watchRaf)
    window.removeEventListener('input', onChange, true)
    window.removeEventListener('change', onChange, true)
    window.removeEventListener('scroll', onChange, true)
    window.removeEventListener('resize', schedule)
    document.removeEventListener('selectionchange', onCaret)
    window.removeEventListener('focusin', onChange, true)
    window.removeEventListener('focusout', onChange, true)
    offInput()
    if (shownAny) window.qa.popLayerHide()
  })

  function send(): void {
    raf = 0
    const live = roots.filter((r) => r.isConnected)
    const win = { w: window.innerWidth, h: window.innerHeight }
    const box = popBox(live.map((r) => r.getBoundingClientRect()), win, devicePixelRatio)
    if (!box) {
      if (shownAny) window.qa.popLayerHide()
      shownAny = false
      return
    }
    const css = stylesNow()
    const key = stylesKey(css)
    const frame: PopFrame = {
      seq: ++seq,
      box,
      win,
      html: live.map(markupOf).join(''),
      root: { html: attrsOf(document.documentElement), body: attrsOf(document.body) },
      ...(key !== cssKey ? { css } : {}),
      scrolls: live.flatMap((r, i) => scrollsOf(r, i)),
      ...focusOf(live),
    }
    cssKey = key
    sent = live
    shownAny = true
    window.qa.popLayerShow(frame)
  }

  // ---------- what was done in the layer, done on the popover ----------
  let hovered: Element | null = null
  function act(i: PopInput): void {
    switch (i.kind) {
      case 'pointer': {
        // (the layer's edge beyond the popovers: what of the window is there takes it)
        const el = i.path ? byPath(i.path) : document.elementFromPoint(i.x, i.y)
        if (!el) return
        const init = { bubbles: true, cancelable: true, composed: true, view: window, clientX: i.x, clientY: i.y, button: i.button, buttons: i.buttons, detail: i.detail, ctrlKey: i.ctrl, shiftKey: i.shift, altKey: i.alt, metaKey: i.meta }
        const ev = i.type.startsWith('pointer') ? new PointerEvent(i.type, { ...init, pointerId: 1, pointerType: 'mouse', isPrimary: true }) : new MouseEvent(i.type, init)
        withLayerCapture(() => el.dispatchEvent(ev))
        return
      }
      case 'field':
        return applyFieldEdit(byPath(i.path), i)
      case 'key':
        return applyKey(i.path ? byPath(i.path) : null, i)
      case 'focus':
        layerFocusSeq = i.seq
        ;(byPath(i.path) as HTMLElement | null)?.focus()
        // (the frame tells the layer this move was done, even if the focus did not change here)
        return void schedule()
      case 'hover':
        return hoverTo(i.path ? byPath(i.path) : null, i.x, i.y)
      case 'wheel': {
        const el = byPath(i.path)
        el?.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, composed: true, clientX: i.x, clientY: i.y, deltaX: i.dx, deltaY: i.dy, ctrlKey: i.ctrl, shiftKey: i.shift, altKey: i.alt, metaKey: i.meta }))
        return
      }
      case 'scroll': {
        const el = byPath(i.path)
        if (!el) return
        el.scrollTop = i.top
        el.scrollLeft = i.left
        return
      }
      case 'painted':
        return
      default: {
        const never: never = i
        return never
      }
    }
  }
  /** The pointer over another element: left from the old one's line of parents, entered into the new one's. */
  function hoverTo(el: Element | null, x: number, y: number): void {
    if (el === hovered) return
    const init = { bubbles: true, composed: true, view: window, clientX: x, clientY: y }
    const chain = (e: Element | null) => {
      const out: Element[] = []
      for (let n = e; n; n = n.parentElement) out.push(n)
      return out
    }
    const from = chain(hovered)
    const to = chain(el)
    if (hovered) {
      hovered.dispatchEvent(new MouseEvent('mouseout', { ...init, relatedTarget: el }))
      for (const n of from) if (!to.includes(n)) n.dispatchEvent(new MouseEvent('mouseleave', { ...init, bubbles: false, relatedTarget: el }))
    }
    if (el) {
      el.dispatchEvent(new MouseEvent('mouseover', { ...init, relatedTarget: hovered }))
      for (const n of to.reverse()) if (!from.includes(n)) n.dispatchEvent(new MouseEvent('mouseenter', { ...init, bubbles: false, relatedTarget: hovered }))
    }
    hovered = el
  }
  /** An element of the popovers by its place (the frame it was seen in may be a moment old). */
  function byPath(path: PopPath): Element | null {
    let el: Element | null = sent[path[0]] ?? null
    for (const i of path.slice(1)) el = el?.children[i] ?? null
    return el
  }

  // ---------- a popover as the layer gets it ----------
  /** Its markup: the fields' values written in (the markup has only what they started with); a part of the layout — at its place. */
  function markupOf(root: HTMLElement): string {
    const clone = root.cloneNode(true) as HTMLElement
    const src = root.querySelectorAll('input, textarea, select')
    const dst = clone.querySelectorAll('input, textarea, select')
    src.forEach((s, k) => valueInto(s, dst[k]))
    if (!root.hasAttribute(POP_MIRROR)) return clone.outerHTML
    // (positioned by the layout it is in: in the layer it stands where it is on the screen)
    const r = root.getBoundingClientRect()
    clone.style.position = 'absolute'
    clone.style.inset = '0'
    clone.style.margin = '0'
    return `<div ${POP_WRAP} style="position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px">${clone.outerHTML}</div>`
  }
  return { recheck: schedule }
}

/** A field's value as markup (an input's value, a box ticked, an option chosen, a text area's text). */
function valueInto(s: Element, d: Element | undefined): void {
  if (!d) return
  if (s instanceof HTMLInputElement) {
    if (s.type === 'checkbox' || s.type === 'radio') d.toggleAttribute('checked', s.checked)
    else d.setAttribute('value', s.value)
  } else if (s instanceof HTMLTextAreaElement) d.textContent = s.value
  else if (s instanceof HTMLSelectElement) d.querySelectorAll('option').forEach((o, k) => o.toggleAttribute('selected', k === s.selectedIndex))
}
/** The lists scrolled inside a popover (each by its place). */
function scrollsOf(root: Element, index: number): PopFrame['scrolls'] {
  const out: PopFrame['scrolls'] = []
  const walk = (el: Element, path: PopPath) => {
    if (el.scrollTop || el.scrollLeft) out.push({ path, top: el.scrollTop, left: el.scrollLeft })
    for (let k = 0; k < el.children.length; k++) walk(el.children[k], [...path, k])
  }
  walk(root, [index])
  return out
}
const attrsOf = (el: Element): Array<[string, string]> => [...el.attributes].map((a) => [a.name, a.value])
/** The window's styles: its sheets by address, its inline ones by text. */
function stylesNow(): PopStyles {
  return {
    links: [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((l) => l.href),
    inline: [...document.querySelectorAll('style')].map((s) => s.textContent ?? ''),
  }
}
/** What tells the styles changed (the sheets' addresses, the inline ones' sizes). */
const stylesKey = (css: PopStyles) => JSON.stringify(css.links) + css.inline.map((t) => t.length).join(',')

/**
 * A pointer's act from the layer done here: the pointer itself is held by the layer (pressed there, every move till
 * it goes up comes to the element it was pressed on — pop/main.ts), so a handler's own pointer capture has nothing
 * to take here (it would throw on a pointer this page does not hold): it is let be meanwhile.
 */
function withLayerCapture(run: () => void): void {
  const proto = Element.prototype
  const set = proto.setPointerCapture
  const release = proto.releasePointerCapture
  proto.setPointerCapture = () => undefined
  proto.releasePointerCapture = () => undefined
  try {
    run()
  } finally {
    proto.setPointerCapture = set
    proto.releasePointerCapture = release
  }
}
