import { EditorView, keymap } from '@codemirror/view'
import { searchKeymap } from '@codemirror/search'
import { readingMode } from './readingMode'
import { shownSelection } from './shownText'

/**
 * The reading mode itself: no Markdown signs, no caret, the text chosen and copied as it is seen; the keys are the
 * page's own (arrows, Page Down — scroll). What keeps the text unchanged — readOnlyGuard.
 */

/** The whole text chosen. */
const chooseAll = (v: EditorView): boolean => {
  v.dispatch({ selection: { anchor: 0, head: v.state.doc.length } })
  return true
}
/** What is chosen inside one block (a cell's words, a part of a result): the page's own selection — not the note's. */
function chosenInBlock(v: EditorView): string | undefined {
  const s = getSelection()
  if (!s?.rangeCount) return undefined
  const { commonAncestorContainer: at } = s.getRangeAt(0)
  const block = (at instanceof Element ? at : at.parentElement)?.closest('.cm-comp, .cm-noteprops')
  return block && v.contentDOM.contains(block) ? s.toString() : undefined
}
const copyAsShown = EditorView.domEventHandlers({
  copy(e, v) {
    const text = chosenInBlock(v) ?? shownSelection(v)
    if (text) e.clipboardData?.setData('text/plain', text)
    e.preventDefault()
    return true
  },
})

/** The reading mode's part of the editor. */
export const readingView = [readingMode.of(true), EditorView.editable.of(false), EditorView.contentAttributes.of({ tabindex: '0' }), copyAsShown, keymap.of([{ key: 'Mod-a', run: chooseAll }, ...searchKeymap])]
