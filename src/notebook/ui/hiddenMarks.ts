import type { Extension } from '@codemirror/state'
import { Decoration, EditorView, MatchDecorator, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { HIDDEN_ON_SCREEN } from '@shared/notebook/hiddenFields'

/** The masks of hidden values in a read-only code view: marked as clickable; a click — the n-th of them revealed. */
export function hiddenMarks(reveal: (n: number) => void): Extension[] {
  const decorator = new MatchDecorator({ regexp: new RegExp(HIDDEN_ON_SCREEN, 'g'), decoration: Decoration.mark({ class: 'cm-hidden-value', attributes: { title: 'Скрыто от ИИ — показать' } }) })
  const marks = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      constructor(view: EditorView) {
        this.decorations = decorator.createDeco(view)
      }
      update(u: ViewUpdate) {
        this.decorations = decorator.updateDeco(u, this.decorations)
      }
    },
    { decorations: (p) => p.decorations },
  )
  const clicks = EditorView.domEventHandlers({
    mousedown(e, view) {
      const pos = view.posAtCoords({ x: e.clientX, y: e.clientY })
      if (pos === null) return false
      const text = view.state.doc.toString()
      // (which mask, by its order in the text)
      for (let i = text.indexOf(HIDDEN_ON_SCREEN), n = 0; i >= 0 && i <= pos; i = text.indexOf(HIDDEN_ON_SCREEN, i + 1), n++)
        if (pos <= i + HIDDEN_ON_SCREEN.length) {
          reveal(n)
          return true
        }
      return false
    },
  })
  const look = EditorView.baseTheme({ '.cm-hidden-value': { cursor: 'pointer', color: 'var(--muted)', borderBottom: '1px dashed var(--border-3)' } })
  return [marks, clicks, look]
}
