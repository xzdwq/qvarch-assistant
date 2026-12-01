import type { PopInput } from '@shared/popLayer'

/**
 * What the layer's real fields did, done on the window's own fields (lib/popMirror): an edit — the field's value and
 * cursor set and its own input told (v-model and every handler hear it as typing); a key — the window's handlers get
 * it, and a line break the layer held back is put in only if none of them took the key.
 */
type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
const isField = (el: Element | null): el is Field => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement
const hasCursor = (el: Field): el is HTMLInputElement | HTMLTextAreaElement => !(el instanceof HTMLSelectElement) && el.selectionStart !== null

/** An edit of a field in the layer, done on the window's field. */
export function applyFieldEdit(el: Element | null, e: Extract<PopInput, { kind: 'field' }>): void {
  if (!isField(el)) return
  if (e.checked !== undefined && el instanceof HTMLInputElement) el.checked = e.checked
  else if (e.value !== undefined && el.value !== e.value) el.value = e.value
  if (e.start !== undefined && hasCursor(el)) el.setSelectionRange(e.start, e.end ?? e.start)
  if (e.fire === 'select') return
  el.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
  if (e.fire === 'change' || el instanceof HTMLSelectElement || e.checked !== undefined) el.dispatchEvent(new Event('change', { bubbles: true }))
}

/** A key in the layer, given to the window's handlers (at the field that has the typing, else the page itself). */
export function applyKey(el: Element | null, k: Extract<PopInput, { kind: 'key' }>): void {
  const target = el ?? document.activeElement ?? document.body
  const ev = new KeyboardEvent(k.type, { key: k.key, code: k.code, repeat: k.repeat, ctrlKey: k.ctrl, shiftKey: k.shift, altKey: k.alt, metaKey: k.meta, bubbles: true, cancelable: true, composed: true })
  target.dispatchEvent(ev)
  // (a line break the layer held back: the window's field gets it only if no handler took the key)
  if (k.type !== 'keydown' || k.insert === undefined || ev.defaultPrevented || !isField(target) || !hasCursor(target)) return
  const start = k.start ?? target.selectionStart ?? target.value.length
  const end = k.end ?? target.selectionEnd ?? start
  target.setRangeText(k.insert, start, end, 'end')
  target.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
}
