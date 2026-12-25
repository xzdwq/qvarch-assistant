import { EditorState, StateField, type Range } from '@codemirror/state'
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view'
import { docText, noteParseOf } from '@nb/domain/noteParse'
import { privateText } from './privateText'

/**
 * A loop's band: on the left of all it holds (its start, its blocks, its text, its end) — a loop in a loop, one
 * more band. Text lines get it as a line decoration; components set it on their own box (setLoopBand).
 */

/** The band on a component's box (0 — in no loop). */
export function setLoopBand(dom: HTMLElement, band: number): void {
  dom.classList.toggle('cm-loopband', band > 0)
  if (band > 0) dom.style.setProperty('--ld', String(band))
  else dom.style.removeProperty('--ld')
}
/** The lines of text in loops: their bands. */
function buildBands(state: EditorState): DecorationSet {
  // (no loops in a document of the safe)
  if (state.facet(privateText)) return Decoration.none
  const { lines, loops, depth } = noteParseOf(docText(state.doc))
  if (!loops.some((l) => l.end !== undefined)) return Decoration.none
  const out: Range<Decoration>[] = []
  for (let i = 1; i <= lines.length; i++) if (depth[i]) out.push(Decoration.line({ class: 'cm-loopband', attributes: { style: `--ld: ${depth[i]}` } }).range(state.doc.line(i).from))
  return Decoration.set(out)
}
export const loopBands = StateField.define<DecorationSet>({
  create: buildBands,
  update: (v, tr) => (tr.docChanged ? buildBands(tr.state) : v),
  provide: (f) => EditorView.decorations.from(f),
})
