import { Transaction } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { offerFenceLanguages } from './fenceLanguages'
import { toggleCodeBlock, toggleMark, type FormatEdit, type InlineMark } from './toolbar/formatEdits'

/** Formatting carried out in the editor: a pure edit (toolbar/formatEdits) dispatched; the selection made code. */

/**
 * A formatting edit carried out (an undo step of its own, scrolled to); false — it had nothing to do. A code block
 * made: the cursor is at its language — the languages are offered at once.
 */
export function runEdit(v: EditorView, edit: FormatEdit): boolean {
  const spec = edit(v.state)
  if (!spec) return false
  v.dispatch({ ...spec, scrollIntoView: true, annotations: Transaction.userEvent.of('input.format') })
  offerFenceLanguages(v)
  return true
}
/** A mark toggled — a command for a keymap (Ctrl+B — bold, Ctrl+I — italic). */
export const markKey = (kind: InlineMark) => (v: EditorView) => (runEdit(v, toggleMark(kind)), true)

/** The selection as code: several lines (or a line with its break) — a code block, a part of one line — inline code. */
export function selectionToCode(v: EditorView): void {
  const r = v.state.selection.main
  const text = v.state.sliceDoc(r.from, r.to)
  runEdit(v, text.includes('\n') ? toggleCodeBlock : toggleMark('code'))
}
