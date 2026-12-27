import { StateEffect, type Extension } from '@codemirror/state'
import { Decoration, ViewPlugin, WidgetType, type DecorationSet, type EditorView, type ViewUpdate } from '@codemirror/view'
import { watch } from 'vue'
import { pieceShown, pieceTitle, type VarPiece } from '@shared/varPieces'
import { VAR_VALUE } from './varLook'

const redraw = StateEffect.define<null>()

class ValueWidget extends WidgetType {
  constructor(
    readonly shown: string,
    readonly title: string,
  ) {
    super()
  }
  override eq(o: ValueWidget): boolean {
    return o.shown === this.shown && o.title === this.title
  }
  toDOM(): HTMLElement {
    const el = document.createElement('span')
    el.className = VAR_VALUE
    el.textContent = this.shown
    el.title = this.title
    return el
  }
  // (a click goes to the editor: the caret is put there)
  override ignoreEvent(): boolean {
    return false
  }
}

/** A code field out of focus shows the variables' values in their places; in focus — the text as it is written. */
export function varValues(pieces: () => readonly VarPiece[]): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      private editing: boolean
      /** The button is down on it: the text is not moved under the pointer until it is let go. */
      private pressed = false
      private gone = false
      private readonly unwatch: () => void
      constructor(private readonly view: EditorView) {
        this.editing = view.hasFocus
        this.decorations = this.build()
        this.unwatch = watch(pieces, () => this.draw(), { flush: 'post' })
      }
      update(u: ViewUpdate): void {
        if (u.focusChanged && !this.pressed) this.editing = u.view.hasFocus
        if (u.docChanged || u.focusChanged || u.transactions.some((t) => t.effects.some((e) => e.is(redraw)))) this.decorations = this.build()
      }
      press(): void {
        this.pressed = true
        const release = () => {
          this.pressed = false
          this.editing = this.view.hasFocus
          this.draw()
        }
        window.addEventListener('mouseup', release, { once: true })
      }
      destroy(): void {
        this.gone = true
        this.unwatch()
      }
      private draw(): void {
        if (!this.gone) this.view.dispatch({ effects: redraw.of(null) })
      }
      private build(): DecorationSet {
        if (this.editing) return Decoration.none
        const { doc } = this.view.state
        // (the pieces may be of the text a moment ago: only what still stands there is replaced)
        const known = pieces().filter((p) => p.hint && p.to <= doc.length && doc.sliceString(p.from, p.to) === p.text)
        return Decoration.set(known.map((p) => Decoration.replace({ widget: new ValueWidget(pieceShown(p), pieceTitle(p) ?? '') }).range(p.from, p.to)))
      }
    },
    {
      decorations: (v) => v.decorations,
      eventHandlers: {
        mousedown() {
          this.press()
        },
      },
    },
  )
}
