import type { Text } from '@codemirror/state'
import type { DecorationSet, EditorView } from '@codemirror/view'
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { shownPiece, type DrawnPlace } from '@shared/shownText'
import { shownTextOf } from '@nb/domain/blockLabel'
import { componentRanges } from './components/componentField'
import { decorate } from './livePreview'
import { valueChipsIn } from './valueChips'

/** A widget that stands for words (a link's name, a value) says them; none — nothing to copy (a picture, a bar). */
export interface SaysText {
  readonly saysText: string
}
const saidBy = (widget: unknown): string => (widget && typeof (widget as Partial<SaysText>).saysText === 'string' ? (widget as SaysText).saysText : '')

/** What a set of decorations draws in place of the text (a line with nothing left of it goes whole). */
function placesOf(doc: Text, set: DecorationSet, from: number, to: number): DrawnPlace[] {
  const out: DrawnPlace[] = []
  set.between(from, to, (a, b, d) => {
    if (b === a || !d.point) return
    const shown = saidBy(d.spec.widget)
    const l = doc.lineAt(a)
    out.push({ from: a, to: !shown && l.from === a && l.to === b ? Math.min(doc.length, b + 1) : b, shown })
  })
  return out
}

/** The chosen text as the reading mode shows it: no Markdown signs, links and values as their words, blocks as their text. */
export function shownSelection(view: EditorView): string {
  const s = view.state
  return s.selection.ranges
    .filter((r) => !r.empty)
    .map(({ from, to }) => {
      // (the text off the screen too: drawn here as it would be there)
      const lines = [{ from: s.doc.lineAt(from).from, to: s.doc.lineAt(to).to }]
      const tree = ensureSyntaxTree(s, lines[0].to, 500) ?? syntaxTree(s)
      const blocks = componentRanges(s).map((c) => ({ from: c.from, to: c.to, shown: shownTextOf(c.kind, c.src) }))
      const places = [...blocks, ...placesOf(s.doc, decorate(s, tree, lines, false), from, to), ...placesOf(s.doc, valueChipsIn(view, lines, false), from, to)]
      return shownPiece(s.doc.toString(), places, from, to)
    })
    .join('\n')
}
