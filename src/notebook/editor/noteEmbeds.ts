import { createApp, h, type App } from 'vue'
import { EditorView, WidgetType } from '@codemirror/view'
import type { NoteEmbed } from '@shared/notebook/noteEmbed'
import NoteEmbedView from '../ui/NoteEmbedView.vue'
import { editorHost } from './editorHost'

/** `![[Заметка#Раздел]]` alone on its line drawn as that note's text (shared/notebook/noteEmbed); the cursor on the line — its text. */

const apps = new WeakMap<HTMLElement, { app: App; seen: ResizeObserver }>()

export class NoteEmbedWidget extends WidgetType {
  constructor(readonly embed: NoteEmbed) {
    super()
  }
  get saysText(): string {
    return this.embed.place ? `${this.embed.note} › ${this.embed.place}` : this.embed.note
  }
  eq(o: NoteEmbedWidget): boolean {
    return o.embed.note === this.embed.note && o.embed.place === this.embed.place
  }
  toDOM(view: EditorView): HTMLElement {
    const dom = document.createElement('div')
    dom.className = 'cm-noteembed'
    const app = createApp({ render: () => h(NoteEmbedView, { embed: this.embed, notePath: view.state.facet(editorHost).notePath() }) })
    app.mount(dom)
    // (the note's text read, typed into elsewhere: its height changes — the editor measures again)
    const seen = new ResizeObserver(() => view.requestMeasure())
    seen.observe(dom)
    apps.set(dom, { app, seen })
    return dom
  }
  destroy(dom: HTMLElement): void {
    const a = apps.get(dom)
    a?.seen.disconnect()
    a?.app.unmount()
  }
  ignoreEvent(): boolean {
    return true
  }
}
