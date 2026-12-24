import { EditorState, StateEffect, StateField, type Text } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view'
import { createApp, h, type App } from 'vue'
import { moveProp, propsOf, renameProp, withFrontMatter, withProp, type PropValue } from '@shared/notebook/noteProps'
import { MARK_LINE } from '@shared/notebook/noteEmbed'
import { BLOCK_READONLY } from '../ui/blockReadonly'
import NotePropsView from '../ui/NotePropsView.vue'
import { editorHost } from './editorHost'
import { chatMd, chatRoomOf } from '../blocks/chat/model'
import { fencedBlocksOf } from '../domain/noteBlocks'

/**
 * A note's properties (front matter, shared/notebook/noteProps) drawn as their panel in place of the YAML; «YAML» on
 * the panel shows the text (until the cursor leaves it); a row dragged — the property moved. A change is written as the least edit of the text (undo
 * and a shared note see one small change).
 */

/** How far down the front matter is looked for (lines). */
const HEAD_LINES = 400

/** The front matter's range in the text (its `---` line's start, its closing line's end); none — no front matter. */
export function frontPos(doc: Text): { from: number; to: number } | undefined {
  let no = 1
  while (no <= doc.lines && MARK_LINE.test(doc.line(no).text)) no++
  if (no > doc.lines || doc.line(no).text.trim() !== '---') return undefined
  const open = doc.line(no)
  for (let i = no + 1; i <= Math.min(doc.lines, no + HEAD_LINES); i++) if (/^(---|\.\.\.)\s*$/.test(doc.line(i).text)) return { from: open.from, to: doc.line(i).to }
  return undefined
}
export const frontField = StateField.define<{ from: number; to: number } | undefined>({
  create: (s) => frontPos(s.doc),
  update: (v, tr) => (tr.docChanged ? frontPos(tr.state.doc) : v),
})

/** «YAML» pressed: the text shown; it goes back to the panel when the cursor leaves it. */
const showRaw = StateEffect.define<boolean>()
const rawField = StateField.define<boolean>({
  create: () => false,
  update(v, tr) {
    if (tr.state.readOnly) return false
    for (const e of tr.effects) if (e.is(showRaw)) return e.value
    if (!v || !tr.selection) return v
    const f = tr.state.field(frontField)
    return !!f && tr.state.selection.ranges.some((r) => r.from <= f.to && r.to >= f.from)
  },
})

/** The least change from one text to another (their common start and end kept). */
export function leastChange(a: string, b: string): { from: number; to: number; insert: string } {
  let s = 0
  while (s < a.length && s < b.length && a[s] === b[s]) s++
  let e = 0
  while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++
  return { from: s, to: a.length - e, insert: b.slice(s, b.length - e) }
}
function rewrite(view: EditorView, make: (text: string) => string): void {
  if (view.state.readOnly) return
  const text = view.state.doc.toString()
  const next = make(text)
  if (next !== text) view.dispatch({ changes: leastChange(text, next), userEvent: 'input.props' })
}

/** Where a chat's block of the note starts (none — not in the note). */
function chatBlockAt(doc: Text, room: string): number | undefined {
  const b = fencedBlocksOf(doc.toString()).find((x) => x.kind === 'chat' && chatRoomOf(x.src) === room)
  return b ? doc.line(b.line0 + 1).from : undefined
}
/** A chat of the note's properties put into the note as its component, under the properties (there already — gone to). */
function putChat(view: EditorView, room: string, title: string): void {
  const at = chatBlockAt(view.state.doc, room)
  if (at !== undefined) {
    view.dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at, { y: 'center' }) })
    view.focus()
    return
  }
  const f = view.state.field(frontField)
  if (!f || view.state.readOnly) return
  const insert = `\n\n${chatMd(room, title)}\n`
  view.dispatch({ changes: { from: f.to, insert }, userEvent: 'input.props', effects: EditorView.scrollIntoView(f.to + 2, { y: 'start' }) })
}

const apps = new WeakMap<HTMLElement, App>()
class PropsWidget extends WidgetType {
  constructor(readonly yaml: string) {
    super()
  }
  eq(o: PropsWidget): boolean {
    return o.yaml === this.yaml
  }
  toDOM(view: EditorView): HTMLElement {
    const dom = document.createElement('div')
    dom.className = 'cm-noteprops'
    const app = createApp({
      render: () =>
        h(NotePropsView, {
          props: propsOf(this.yaml),
          notePath: view.state.facet(editorHost).notePath(),
          onSet: (key: string, value: PropValue | undefined) => rewrite(view, (t) => withProp(t, key, value)),
          onRename: (from: string, to: string) => rewrite(view, (t) => renameProp(t, from, to)),
          onMove: (key: string, to: number) => rewrite(view, (t) => moveProp(t, key, to)),
          onChat: (room: string, title: string) => putChat(view, room, title),
          onRaw: () => {
            const f = view.state.field(frontField)
            view.dispatch({ effects: showRaw.of(true), selection: f ? { anchor: f.from + 4 } : undefined })
            view.focus()
          },
        }),
    })
    app.provide(BLOCK_READONLY, view.state.facet(editorHost).readonly)
    app.mount(dom)
    apps.set(dom, app)
    return dom
  }
  updateDOM(): boolean {
    return false
  }
  destroy(dom: HTMLElement): void {
    apps.get(dom)?.unmount()
  }
  ignoreEvent(): boolean {
    return true
  }
}

function build(s: EditorState): DecorationSet {
  const f = s.field(frontField)
  if (!f || s.field(rawField)) return Decoration.none
  // (the marks before it stay their own lines)
  return Decoration.set([Decoration.replace({ widget: new PropsWidget(s.sliceDoc(f.from, f.to)), block: true }).range(f.from, f.to)])
}
const decoField = StateField.define<DecorationSet>({
  create: build,
  update: (v, tr) => (tr.docChanged || tr.effects.length || tr.selection ? build(tr.state) : v),
  provide: (f) => [EditorView.decorations.from(f), EditorView.atomicRanges.of((view) => view.state.field(f))],
})

/** The note's properties' panel made (an empty one) and shown. */
export function addFrontMatter(view: EditorView): void {
  rewrite(view, withFrontMatter)
  const f = view.state.field(frontField)
  if (f) view.dispatch({ effects: [showRaw.of(false), EditorView.scrollIntoView(f.from, { y: 'start' })] })
}

/** The properties' panel (with the fields it reads). */
export const frontMatter = [frontField, rawField, decoField]
