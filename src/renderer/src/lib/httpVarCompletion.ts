import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import { EditorState, type Extension } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import type { VarHint } from '@shared/httpEnv'

/** Where a variable's name is typed: in `{{…}}` (closed when taken), in a script's qa.get('…') / qa.set('…'). */
const PLACES: Array<{ typed: RegExp; closes: boolean }> = [
  { typed: /\{\{\s*[\w.-]*$/, closes: true },
  { typed: /\bqa\.(?:get|set)\(\s*['"`][\w.-]*$/, closes: false },
]
/** The name put in; its «}}» added, unless it is there already. */
const putClosed = (view: EditorView, c: Completion, from: number, to: number): void => {
  const rest = /^[\w.-]*\s*\}\}/.exec(view.state.sliceDoc(to, to + 200))
  const insert = `${c.label}}}`
  view.dispatch({ changes: { from, to: to + (rest?.[0].length ?? 0), insert }, selection: { anchor: from + insert.length }, userEvent: 'input.complete' })
}
/** Variables offered in a code field (a body, a script, a note's request): `hints` — asked for as typing starts. */
export function varCompletion(hints: () => VarHint[] | Promise<VarHint[]>): Extension {
  const source = async (c: CompletionContext): Promise<CompletionResult | null> => {
    const place = PLACES.map((p) => ({ ...p, at: c.matchBefore(p.typed) })).find((p) => p.at)
    if (!place?.at) return null
    const from = c.pos - /[\w.-]*$/.exec(place.at.text)![0].length
    const options = (await hints()).map((h) => ({ label: h.name, detail: [h.value.slice(0, 60), h.from].filter(Boolean).join(' · '), type: 'variable', boost: 50, ...(place.closes ? { apply: putClosed } : {}) }))
    return { from, validFor: /^[\w.-]*$/, options }
  }
  return EditorState.languageData.of(() => [{ autocomplete: source }])
}
