import { createApp, h, type App } from 'vue'
import { EditorView, WidgetType } from '@codemirror/view'
import type { LinkCard } from '@shared/notebook/linkCards'
import LinkCardView from '../ui/LinkCardView.vue'
import { editorHost } from './editorHost'
import { openUrl } from '@renderer/lib/links'
import { caretInto } from './linkClick'
import { isReading } from './readingMode'
import { LINK_ATTR } from '@shared/notebook/linkActions'

/**
 * A link alone on its line drawn as its card (shared/notebook/linkCards); the cursor on the line — its text (a click
 * puts it there; Ctrl+click opens the link — linkClick); the right click — its menu (contextMenu/linkMenu).
 */

const apps = new WeakMap<HTMLElement, { app: App; seen: ResizeObserver }>()

export class LinkCardWidget extends WidgetType {
  constructor(readonly card: LinkCard) {
    super()
  }
  get saysText(): string {
    return this.card.url
  }
  eq(o: LinkCardWidget): boolean {
    return o.card.url === this.card.url
  }
  toDOM(view: EditorView): HTMLElement {
    const dom = document.createElement('span')
    dom.className = 'cm-linkcard'
    dom.setAttribute(LINK_ATTR, this.card.url)
    const app = createApp({ render: () => h(LinkCardView, { card: this.card, notePath: view.state.facet(editorHost).notePath(), edit: () => (isReading(view) ? openUrl(this.card.url, true) : caretInto(view, dom)), reading: () => isReading(view) }) })
    app.mount(dom)
    // (its height known once the page is read: the editor measures again)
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
