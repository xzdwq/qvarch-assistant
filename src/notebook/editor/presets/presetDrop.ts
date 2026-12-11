import { EditorView } from '@codemirror/view'
import { componentRanges } from '../components/componentField'
import { lineGapAt, lineGapTop } from '../components/dragDrop'
import type { PresetTarget } from './presetInsert'

/**
 * A template (an item of it) dragged over the notes: the note under the pointer (any pane's, one that can be
 * edited) and the place it would go — a gap between lines (a line shows it), or, for words, a point of a line (a
 * caret shows it; never inside a component — then the gap).
 */
export interface PresetDrop {
  view: EditorView
  target: Exclude<PresetTarget, { kind: 'cursor' }>
}

/** The place under the window's point (`inline` — words: a point of a line); none — no note there. */
export function presetDropAt(x: number, y: number, inline: boolean): PresetDrop | undefined {
  const el = document.elementFromPoint(x, y)?.closest('.cm-editor')
  const view = el instanceof HTMLElement ? EditorView.findFromDOM(el) : null
  if (!view || view.state.readOnly) return undefined
  if (inline) {
    const at = view.posAtCoords({ x, y })
    if (at !== null && !componentRanges(view.state).some((c) => at > c.from && at < c.to)) return { view, target: { kind: 'point', at } }
  }
  return { view, target: { kind: 'gap', at: lineGapAt(view, y) } }
}

/** The mark of the place (a line between lines, a caret in a line), over everything. */
export class PresetDropMark {
  private readonly el = document.createElement('div')
  constructor() {
    this.el.style.display = 'none'
    document.body.append(this.el)
  }
  show(d: PresetDrop | undefined): void {
    const box = d ? this.boxOf(d) : undefined
    this.el.style.display = box ? 'block' : 'none'
    if (!box) return
    this.el.className = box.caret ? 'cm-preset-caret' : 'cm-comp-drop'
    Object.assign(this.el.style, { left: `${box.left}px`, top: `${box.top}px`, width: box.caret ? '' : `${box.width}px`, height: box.caret ? `${box.height}px` : '' })
  }
  remove(): void {
    this.el.remove()
  }
  private boxOf({ view, target }: PresetDrop): { left: number; top: number; width: number; height: number; caret: boolean } | undefined {
    if (target.kind === 'point') {
      const c = view.coordsAtPos(target.at)
      return c ? { left: c.left - 1, top: c.top, width: 2, height: c.bottom - c.top, caret: true } : undefined
    }
    const top = lineGapTop(view, target.at)
    const content = view.contentDOM.getBoundingClientRect()
    return top === undefined ? undefined : { left: content.left, top: top - 1, width: content.width, height: 3, caret: false }
  }
}
