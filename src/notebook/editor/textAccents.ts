import type { Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { findDates } from '@shared/dateFormat'
import { textAccents, TEXT_ACCENTS, type TextAccent } from '@shared/notebook/textAccents'
import { dateFormatsKnown } from '@renderer/lib/dateFormats'
import { codeFencesField } from './codeBlocks'
import { componentRanges } from './components/componentField'
import { frontField } from './frontMatter'

/**
 * The accents of the note's plain text (shared/notebook/textAccents): dates, numbers, codes, capitals, quotes,
 * asides, a line's label, separators — quiet colours, the text itself unchanged. Drawn again only when the text or
 * the visible part changes (not on the cursor's moves); code, components and the properties are not looked into.
 */

/** Each accent's mark (its look — theme.ts, `.cm-tx-<kind>`). */
const MARKS = Object.fromEntries(TEXT_ACCENTS.map((k) => [k, Decoration.mark({ class: `cm-tx-${k}` })])) as Record<TextAccent, Decoration>

const HEADING = /^#{1,6}\s/

function build(v: EditorView): DecorationSet {
  const s = v.state
  const formats = dateFormatsKnown.value
  const fences = s.field(codeFencesField, false) ?? []
  const comps = componentRanges(s)
  const front = s.field(frontField, false)
  const skip = (pos: number) => (front && pos >= front.from && pos <= front.to) || fences.some((b) => pos >= b.from && pos <= b.to) || comps.some((c) => pos >= c.from && pos <= c.to)
  const out: Range<Decoration>[] = []
  for (const { from, to } of v.visibleRanges) {
    for (let pos = from; pos <= to; ) {
      const line = s.doc.lineAt(pos)
      pos = line.to + 1
      // (a heading is an accent itself)
      if (line.length < 2 || HEADING.test(line.text) || skip(line.from)) continue
      const dates = /\d/.test(line.text) ? findDates(line.text, formats) : []
      for (const a of textAccents(line.text, dates)) out.push(MARKS[a.kind].range(line.from + a.at, line.from + a.at + a.len))
    }
  }
  return Decoration.set(out, true)
}

export const textAccentMarks = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(v: EditorView) {
      this.decorations = build(v)
    }
    update(u: ViewUpdate): void {
      if (u.docChanged || u.viewportChanged) this.decorations = build(u.view)
    }
  },
  { decorations: (p) => p.decorations },
)
