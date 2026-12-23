/**
 * The text fields of a note's blocks (a table's cell, any `<textarea>` / text `<input>` inside the note): the one being
 * typed in, a text put in at its caret as if typed (its own undo, its `input` event), and held while a picker beside
 * it has the focus — a field that is one only while focused (a table's cell) stays one then.
 */

export type NoteField = HTMLTextAreaElement | HTMLInputElement
/** The `<input>` types that take free text. */
const TEXT_INPUT_TYPES = ['text', 'search', 'url', 'email', 'tel'] as const
const isTextInput = (el: Element): el is HTMLInputElement => el instanceof HTMLInputElement && (TEXT_INPUT_TYPES as readonly string[]).includes(el.type)

/** The field being typed in inside `root` (none — the focus is elsewhere, or the field takes no typing). */
export function focusedField(root: HTMLElement): NoteField | undefined {
  const el = document.activeElement
  if (!el || !root.contains(el)) return undefined
  if (!(el instanceof HTMLTextAreaElement) && !isTextInput(el)) return undefined
  return el.readOnly || el.disabled ? undefined : el
}

/** A field's selection (where a text goes in later). */
export const fieldSelection = (el: NoteField): [number, number] => [el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length]

/** A text put in the field at `sel` (none — its own selection), as typed: the field's undo has it, its `input` fires. */
export function insertIntoField(el: NoteField, text: string, sel?: [number, number]): void {
  el.focus()
  if (sel) el.setSelectionRange(sel[0], sel[1])
  if (document.execCommand('insertText', false, text)) return
  // (no editing command there: the text set and the field told)
  el.setRangeText(text, el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length, 'end')
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

/** The fields held by a picker beside them: their loss of the focus is not a leaving. */
const held = new WeakSet<EventTarget>()
export const holdField = (el: NoteField) => void held.add(el)
/** Whether a field's blur is a picker's taking the focus (its owner keeps it a field). */
export const isFieldHeld = (el: EventTarget | null) => !!el && held.has(el)
/**
 * The picker done: the field let go. `back` — the focus goes back to it (a pick, or nothing else focused); else it
 * is told it was left (its owner's blur runs now).
 */
export function releaseField(el: NoteField, back: boolean): void {
  held.delete(el)
  if (!el.isConnected) return
  if (back) el.focus()
  else el.dispatchEvent(new FocusEvent('blur'))
}
