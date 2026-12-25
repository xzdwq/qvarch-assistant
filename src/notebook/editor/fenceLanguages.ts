import type { EditorState, Text } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { autocompletion, startCompletion, type Completion, type CompletionContext, type CompletionResult, type CompletionSource } from '@codemirror/autocomplete'
import { FENCE_PICK } from '@renderer/lib/codeblocks'
import { closedBelow, fenceNameAt, type FenceName } from '../domain/fenceName'
import { codeFencesField } from './codeBlocks'
import { wikiNotes } from './wikiComplete'
import { noteTags } from './tagComplete'

/**
 * The list of languages on a code block's opening line: while a fence is typed (filtered by what is typed), at every
 * click after its marks — on the name, right after it — and once a selection is made a code block (all of them). Any
 * other name is typed freely; past a space after the name nothing is offered.
 */

/** The opening fence line `pos` is on, after its marks: the line's start and its name's place. */
function nameAt(state: EditorState, pos: number): { lineFrom: number; name: FenceName } | undefined {
  const line = state.doc.lineAt(pos)
  if (!state.field(codeFencesField, false)?.some((f) => f.open === line.number)) return undefined
  const name = fenceNameAt(line.text, pos - line.from)
  return name && { lineFrom: line.from, name }
}

function* linesBelow(doc: Text, pos: number): Generator<string> {
  for (let no = doc.lineAt(pos).number + 1; no <= doc.lines; no++) yield doc.line(no).text
}

/** The name of a picked language written; a block being started (no name yet, or a part typed) is closed too, the cursor inside. */
function writeName(v: EditorView, picked: string, pos: number, starting: boolean): void {
  const at = nameAt(v.state, pos)
  if (!at) return
  const { lineFrom, name } = at
  const close = starting && name.last && !closedBelow(linesBelow(v.state.doc, pos), name.marks)
  const from = lineFrom + name.from
  const insert = close ? `${picked}\n${name.indent}\n${name.indent}${name.marks}` : picked
  v.dispatch({ changes: { from, to: lineFrom + name.to, insert }, selection: { anchor: from + picked.length + (close ? 1 + name.indent.length : 0) } })
}

/** Nothing is picked at first: Enter / space just go on typing; the arrows pick, Enter takes the picked one. */
function fenceLanguages(ctx: CompletionContext): CompletionResult | null {
  const at = nameAt(ctx.state, ctx.pos)
  if (!at) return null
  const from = at.lineFrom + at.name.from
  const to = at.lineFrom + at.name.to
  // (typing — only at the end of the name, nothing after it)
  if (!ctx.explicit && (ctx.pos !== to || !at.name.last)) return null
  const named = to > from
  const options: Completion[] = FENCE_PICK.map((l, i) => ({
    label: l.name,
    detail: l.title,
    boost: -i / FENCE_PICK.length,
    apply: (v: EditorView) => writeName(v, l.name, v.state.selection.main.head, !ctx.explicit || !named),
  }))
  // asked for on a name already there: every language, not only those like it
  if (ctx.explicit && named) return { from: Math.min(from, ctx.pos), to, filter: false, options }
  return { from, to, validFor: /^[^\s`]*$/, options }
}

/** The languages offered when the cursor stands at an opening fence's language. */
export function offerFenceLanguages(v: EditorView): void {
  const { main } = v.state.selection
  if (main.empty && !v.state.readOnly && nameAt(v.state, main.head)) startCompletion(v)
}
/** A click (not a selection of its own keys) — on every one, the cursor there already too: no transaction tells of it. */
const offerOnClick = EditorView.domEventHandlers({
  click(e, v) {
    if (e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) offerFenceLanguages(v)
    return false
  },
})

const completionOf = (...sources: CompletionSource[]) => [autocompletion({ override: sources, activateOnTyping: true, selectOnOpen: false, icons: false, closeOnBlur: true }), offerOnClick]
/** The note's one completion: a fence's languages, the notes after «[[», the tags after «#». */
export const noteCompletion = completionOf(fenceLanguages, wikiNotes, noteTags)
/** A document of the safe: the languages only (it is linked with nothing). */
export const privateCompletion = completionOf(fenceLanguages)
