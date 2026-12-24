import type { Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { AUDIO_EMBED, IMAGE_EMBED } from '@shared/vault'
import { inlineValue, resolvePath, TEMPLATE, type Values } from '@nb/domain/values'
import { envResolver, hiddenMask, type RunEnv } from '@nb/engine'
import { fencedBlocksOf } from '@nb/domain/noteBlocks'
import { docText } from '@nb/domain/noteParse'
import { HIDDEN_ON_SCREEN, maskValue } from '@shared/notebook/hiddenFields'
import { codeFencesField } from './codeBlocks'
import { componentRanges } from './components/componentField'
import { readingMode } from './readingMode'
import { editorHost, refreshDecorations } from './editorHost'

/**
 * The note's values in its text: `{{ login.status }}` drawn as the value where the line stands — the note's, or in
 * a loop the pass shown (the raw text where the cursor is; «no value» — dashed).
 */
class ValueChip extends WidgetType {
  constructor(
    readonly path: string,
    readonly shown: string,
    readonly ok: boolean,
  ) {
    super()
  }
  get saysText(): string {
    return this.shown
  }
  eq(o: ValueChip): boolean {
    return o.path === this.path && o.shown === this.shown && o.ok === this.ok
  }
  toDOM(): HTMLElement {
    const s = document.createElement('span')
    s.className = this.ok ? 'cm-val' : 'cm-val none'
    s.textContent = this.shown
    s.title = this.ok ? `{{ ${this.path} }}` : `{{ ${this.path} }} — нет значения: выполните блок, который его публикует`
    return s
  }
}

/**
 * The values of the lines, kept between redraws (typing, moving the cursor read nothing again): the lines' envs and
 * each env's values — let go when the text changes or the values do (refreshDecorations).
 */
class LineValues {
  envOfLine?: (line: number) => RunEnv
  readonly byEnv = new Map<RunEnv, Values>()
  /** The note's values hidden by their blocks (`hide`): by name, their patterns. */
  hides?: Map<string, string[]>
  constructor(readonly view: EditorView) {}
  at(line: number): Values {
    this.envOfLine ??= envResolver(this.view.state.facet(editorHost).notePath(), docText(this.view.state.doc))
    this.hides ??= new Map(fencedBlocksOf(docText(this.view.state.doc)).flatMap((b) => (b.info.name && b.info.hide ? [[b.info.name, b.info.hide] as const] : [])))
    const env = this.envOfLine(line)
    let vals = this.byEnv.get(env)
    if (!vals) this.byEnv.set(env, (vals = this.masked(env.values())))
    return vals
  }
  /** The values as the text shows them: a hiding block's hidden fields masked. */
  private masked(vals: Values): Values {
    if (!this.hides?.size) return vals
    const out = { ...vals }
    for (const [name, p] of this.hides) if (name in out) out[name] = maskValue(out[name], p, HIDDEN_ON_SCREEN)
    return out
  }
}

/** The chips of the visible lines (not in code, not in components, not on a picture's / a recording's line). */
function buildValueChips(v: EditorView, values: LineValues, ranges: readonly { from: number; to: number }[] = v.visibleRanges, focus = v.hasFocus && !v.state.facet(readingMode)): DecorationSet {
  const notePath = v.state.facet(editorHost).notePath()
  if (!notePath) return Decoration.none
  const s = v.state
  const out: Range<Decoration>[] = []
  const touched = (from: number, to: number) => focus && s.selection.ranges.some((r) => r.from <= to && r.to >= from)
  const fences = s.field(codeFencesField, false) ?? []
  const comps = componentRanges(s)
  const inCodeOrComponent = (pos: number) => fences.some((b) => pos >= b.from && pos <= b.to) || comps.some((c) => pos >= c.from && pos <= c.to)
  const valuesAtLine = (line: number) => values.at(line)
  for (const { from, to } of ranges) {
    for (let pos = from; pos <= to; ) {
      const line = s.doc.lineAt(pos)
      pos = line.to + 1
      if (!line.text.includes('{{') || inCodeOrComponent(line.from) || IMAGE_EMBED.test(line.text) || AUDIO_EMBED.test(line.text)) continue
      const vals = valuesAtLine(line.number)
      TEMPLATE.lastIndex = 0
      let tm: RegExpExecArray | null
      while ((tm = TEMPLATE.exec(line.text))) {
        const a = line.from + tm.index
        const b = a + tm[0].length
        if (touched(a, b)) continue
        const r = resolvePath(vals, tm[1])
        // (a hidden text of the notes, copied into another value — masked too)
        const shown = r.ok ? inlineValue(r.value) : tm[1]
        out.push(Decoration.replace({ widget: new ValueChip(tm[1], r.ok && hiddenMask().text(shown) !== shown ? HIDDEN_ON_SCREEN : shown, r.ok) }).range(a, b))
      }
    }
  }
  return Decoration.set(out, true)
}

/** The chips of any place of the text (a copy takes what is off the screen too). */
export const valueChipsIn = (v: EditorView, ranges: readonly { from: number; to: number }[], focus: boolean): DecorationSet => buildValueChips(v, new LineValues(v), ranges, focus)

/** The value chips, drawn again on every update (the cursor shows the raw text); their values read again only when the text or the values change. */
export const valueChips = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    values: LineValues
    constructor(v: EditorView) {
      this.values = new LineValues(v)
      this.decorations = buildValueChips(v, this.values)
    }
    update(u: ViewUpdate): void {
      if (u.docChanged || u.transactions.some((t) => t.effects.some((e) => e.is(refreshDecorations)))) this.values = new LineValues(u.view)
      this.decorations = buildValueChips(u.view, this.values)
    }
  },
  { decorations: (p) => p.decorations },
)
