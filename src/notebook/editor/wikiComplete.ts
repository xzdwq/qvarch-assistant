import type { CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import type { EditorView } from '@codemirror/view'
import { dirOf, noteName, wikiTargets } from '@nb/domain/notePaths'
import { files } from '@nb/workspace/vaultTreeStore'
import { editorHost } from './editorHost'

/**
 * Typing `[[` offers the notebook's notes: picked — its name goes in (`[[Имя]]`; two notes of one name — by its path),
 * the link closed when it is not yet. `#` / `|` after the name (a section, a label) — typed as usual.
 */
export function wikiNotes(ctx: CompletionContext): CompletionResult | null {
  const line = ctx.state.doc.lineAt(ctx.pos)
  const m = /\[\[([^\][|#\n]*)$/.exec(line.text.slice(0, ctx.pos - line.from))
  if (!m) return null
  const self = ctx.state.facet(editorHost).notePath()
  const notes = files.value.filter((p) => p !== self && p.toLowerCase().endsWith('.md'))
  // (a name two notes share: the path tells them apart)
  const targetOf = wikiTargets(notes)
  const closed = line.text.slice(ctx.pos - line.from).startsWith(']]')
  return {
    from: ctx.pos - m[1].length,
    validFor: /^[^\][|#\n]*$/,
    options: notes.map((p) => {
      const target = targetOf(p)
      return {
        label: noteName(p),
        detail: dirOf(p),
        apply: (v: EditorView, _c: unknown, from: number, to: number) => {
          const insert = closed ? target : `${target}]]`
          v.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length + (closed ? 2 : 0) } })
        },
      }
    }),
  }
}
