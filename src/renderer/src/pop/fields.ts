import type { PopFieldFire, PopInput, PopKeys, PopPath } from '@shared/popLayer'

/**
 * The layer's fields are real fields: the cursor where the click put it, the choosing, the clipboard, undo, any
 * keyboard layout — Chromium's own, in the layer (it keeps the keyboard while one works in it). What they do goes to
 * the window's own fields (lib/popFields): each edit as the field's input, each key for the window's handlers, the
 * focus. A line break in a text area waits for the window: a handler there may take Enter (an «Открыть» on Enter).
 *
 * The window's next frame brings each field's value back: a value the field sent itself (an echo, maybe a moment old)
 * is not put back — it would undo what was typed since; a value the window made itself is.
 */
type TextField = HTMLInputElement | HTMLTextAreaElement
const FIELD = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]'
const isText = (el: Element | null): el is TextField => (el instanceof HTMLInputElement && el.selectionStart !== null) || el instanceof HTMLTextAreaElement
/** Whether an element is (or is inside) a field — its press is the field's own (the cursor put, the field focused). */
export const inField = (el: EventTarget | null): boolean => el instanceof Element && !!el.closest(FIELD)

/** The layer's focus moves told to the window (a frame made before the window knew the last one is not followed). */
let focusMoves = 0
/** Whether the window knew every focus move of the layer when it made a frame (its focus may be followed then). */
export const knowsFocus = (seq: number): boolean => seq === focusMoves

/** The values each field sent lately (an echo of one of them is not put back). */
const sent = new WeakMap<Element, string[]>()
const SENT_KEEP = 40
function remember(el: Element, value: string): void {
  const list = sent.get(el) ?? []
  list.push(value)
  if (list.length > SENT_KEEP) list.shift()
  sent.set(el, list)
}

/**
 * Whether the window's value for a field is to be put into it: not a value the field itself sent lately — an echo of
 * what was typed (maybe a moment old: putting it back would undo what was typed since); a value the window made is.
 */
export function takesValue(el: Element, incoming: string): boolean {
  return !(sent.get(el)?.includes(incoming) ?? false)
}

/** The layer's fields told to the window (`pathOf` — where a field is in the popovers). */
export function watchFields(pathOf: (t: EventTarget | null) => PopPath | null): void {
  const send = (i: PopInput) => window.qa.popLayerInput(i)
  const edit = (el: Element, fire: PopFieldFire) => {
    const path = pathOf(el)
    if (!path) return
    if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) return send({ kind: 'field', path, checked: el.checked, fire })
    if (isText(el)) {
      remember(el, el.value)
      return send({ kind: 'field', path, value: el.value, start: el.selectionStart ?? undefined, end: el.selectionEnd ?? undefined, fire })
    }
    if (el instanceof HTMLSelectElement) send({ kind: 'field', path, value: el.value, fire })
  }
  document.addEventListener('input', (e) => e.target instanceof Element && edit(e.target, 'input'), true)
  document.addEventListener('change', (e) => e.target instanceof Element && !isText(e.target) && edit(e.target, 'change'), true)
  // (the cursor moved, text chosen: the window's field has the same — its code reading the cursor sees it)
  document.addEventListener('selectionchange', () => {
    const el = document.activeElement
    if (isText(el)) {
      const path = pathOf(el)
      if (path) send({ kind: 'field', path, start: el.selectionStart ?? undefined, end: el.selectionEnd ?? undefined, fire: 'select' })
    }
  })
  document.addEventListener('focusin', (e) => {
    const path = e.target instanceof Element && inField(e.target) ? pathOf(e.target) : null
    if (path) send({ kind: 'focus', path, seq: ++focusMoves })
  })
  const key = (type: 'keydown' | 'keyup') => (e: KeyboardEvent) => {
    const el = document.activeElement
    const k: PopKeys = { ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey, meta: e.metaKey }
    const lineBreak = type === 'keydown' && e.key === 'Enter' && el instanceof HTMLTextAreaElement && !e.ctrlKey && !e.altKey && !e.metaKey && !e.isComposing
    // (held back: the window decides — its handler may take Enter; else the break is put there and comes back)
    if (lineBreak) e.preventDefault()
    send({ kind: 'key', type, path: el && el !== document.body ? pathOf(el) : null, key: e.key, code: e.code, repeat: e.repeat, ...k, ...(lineBreak && isText(el) ? { insert: '\n', start: el.selectionStart ?? undefined, end: el.selectionEnd ?? undefined } : {}) })
  }
  document.addEventListener('keydown', key('keydown'), true)
  document.addEventListener('keyup', key('keyup'), true)
}
