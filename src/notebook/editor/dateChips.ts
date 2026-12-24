import type { Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { createApp, h, reactive } from 'vue'
import { findDates, formatDate, type DateValue } from '@shared/dateFormat'
import { IMAGE_EMBED, AUDIO_EMBED } from '@shared/vault'
import DateTimePop from '@renderer/components/DateTimePop.vue'
import { chooseDateFormat, dateFormatsKnown } from '@renderer/lib/dateFormats'
import { codeFencesField } from './codeBlocks'
import { componentRanges } from './components/componentField'
import { frontField } from './frontMatter'
import { ICON_CALENDAR, widgetButton } from './icons'

/**
 * The dates written in the text (any known format, with a time or not: shared/dateFormat) get a calendar on their
 * right: the date, its time and its format picked there — the text rewritten in place (the format chosen is the one
 * «@Дата» writes next). The text stays plain: a date may be typed or edited as any text.
 */

/** The one calendar of the dates in the text (its button's second click closes it). */
const pop = reactive<{ open: boolean; anchor?: HTMLElement; value?: DateValue; format?: string; apply?: (v: DateValue, fmt: string) => void }>({ open: false })
let mounted = false
function showPop(anchor: HTMLElement, value: DateValue, format: string, apply: (v: DateValue, fmt: string) => void): void {
  if (pop.open && pop.anchor === anchor) {
    pop.open = false
    return
  }
  if (!mounted) {
    mounted = true
    const host = document.createElement('div')
    document.body.appendChild(host)
    createApp({
      render: () =>
        h(DateTimePop, {
          open: pop.open,
          'onUpdate:open': (o: boolean) => (pop.open = o),
          anchor: pop.anchor,
          value: pop.value,
          format: pop.format,
          formats: true,
          onApply: (v: DateValue, fmt: string) => pop.apply?.(v, fmt),
        }),
    }).mount(host)
  }
  Object.assign(pop, { anchor, value, format, apply, open: true })
}

/** What a drawn button stands for now (a button kept across a rewrite gets the new date). */
const dataOf = new WeakMap<HTMLElement, DatePickWidget>()
class DatePickWidget extends WidgetType {
  constructor(
    readonly len: number,
    readonly value: DateValue,
    readonly fmt: string,
  ) {
    super()
  }
  eq(o: DatePickWidget): boolean {
    return o.len === this.len && o.fmt === this.fmt && o.value.day === this.value.day && o.value.time === this.value.time
  }
  toDOM(view: EditorView): HTMLElement {
    const b = widgetButton(ICON_CALENDAR, 'Выбрать дату, время и формат', (btn) => {
      const now = dataOf.get(btn) ?? this
      let len = now.len
      showPop(btn, now.value, now.fmt, (v, fmt) => {
        if (!btn.isConnected) return void (pop.open = false)
        const to = view.posAtDOM(btn)
        const text = formatDate(v, fmt)
        view.dispatch({ changes: { from: to - len, to, insert: text }, userEvent: 'input.date' })
        len = text.length
        pop.value = v
        pop.format = fmt
        chooseDateFormat(fmt)
      })
    }, { className: 'cm-date-pick', isolate: true })
    dataOf.set(b, this)
    return b
  }
  /** The same button kept for the date rewritten (its calendar stays open while the time or the format changes). */
  updateDOM(dom: HTMLElement): boolean {
    dataOf.set(dom, this)
    return true
  }
  ignoreEvent(): boolean {
    return true
  }
}

/** The calendars of the visible lines' dates (not in code, components, front matter, a picture's line). */
function build(v: EditorView): DecorationSet {
  const s = v.state
  if (s.readOnly) return Decoration.none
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
      if (!/\d/.test(line.text) || skip(line.from) || IMAGE_EMBED.test(line.text) || AUDIO_EMBED.test(line.text)) continue
      for (const d of findDates(line.text, formats)) {
        // (inside `code` — not a date of the text)
        const before = line.text.slice(0, d.at)
        if ((before.match(/`/g)?.length ?? 0) % 2) continue
        out.push(Decoration.widget({ widget: new DatePickWidget(d.len, d.value, d.fmt), side: 1 }).range(line.from + d.at + d.len))
      }
    }
  }
  return Decoration.set(out, true)
}

export const dateChips = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(v: EditorView) {
      this.decorations = build(v)
    }
    update(u: ViewUpdate): void {
      if (u.docChanged || u.viewportChanged || u.startState.readOnly !== u.state.readOnly) this.decorations = build(u.view)
    }
  },
  { decorations: (p) => p.decorations },
)
