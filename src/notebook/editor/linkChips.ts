import { EditorView, WidgetType } from '@codemirror/view'
import type { LinkChip } from '@shared/notebook/linkCards'
import { noteLinkUrl } from '@shared/noteEvents'
import { iconSvg } from '@renderer/components/Icon.vue'
import { issueOf } from '@renderer/lib/noteEvents'
import { linkInApp, openUrl } from '@renderer/lib/links'
import { editorHost } from './editorHost'
import { LINK_ATTR } from '@shared/notebook/linkActions'
import { issueStatusClass, type RefCardAsk } from './eventChips'

/**
 * A link inside text drawn as a small chip: the site's icon and a short name (a Jira task — its key, summary and
 * status; an e-mail — its address). The cursor on it — its text; a click opens it (the wheel — in the app's browser);
 * the right click — its menu (contextMenu/linkMenu).
 * A link alone on its line is a card instead (linkCards).
 */

/** The sites' icons as data, by page (read once per page while the window lives; few kept). */
const icons = new Map<string, Promise<string | undefined>>()
const ICONS_KEPT = 300
function iconOf(url: string): Promise<string | undefined> {
  let p = icons.get(url)
  if (!p) {
    p = window.qa
      .linkPreview(url)
      .then((c) => c.icon)
      .catch(() => undefined)
    icons.set(url, p)
    if (icons.size > ICONS_KEPT) icons.delete(icons.keys().next().value!)
  }
  return p
}
/** The icon drawn for each kind of chip before (or instead of) the site's own. */
const KIND_ICON: Record<LinkChip['kind'], string> = { web: 'globe', jira: 'jira', mail: 'mail' }

export class LinkChipWidget extends WidgetType {
  constructor(
    readonly chip: LinkChip,
    /** Changes when a task's data may have (a Jira chip draws again). */
    readonly stamp = '',
  ) {
    super()
  }
  eq(o: LinkChipWidget): boolean {
    return o.chip.url === this.chip.url && o.chip.label === this.chip.label && o.stamp === this.stamp
  }
  toDOM(view: EditorView): HTMLElement {
    const c = this.chip
    const box = document.createElement('span')
    box.className = `cm-lchip ${c.kind}`
    box.dataset.link = ''
    box.setAttribute(LINK_ATTR, c.url)
    const ic = document.createElement('span')
    ic.className = 'cm-lchip-ic'
    ic.innerHTML = iconSvg(KIND_ICON[c.kind], 12)
    const text = document.createElement('span')
    text.className = 'cm-lchip-t'
    box.append(ic, text)
    box.title = c.kind === 'mail' ? `Написать: ${c.url.slice(7)}` : c.url
    const issue = c.kind === 'jira' ? issueOf(c.key) : undefined
    switch (c.kind) {
      case 'jira': {
        text.textContent = c.label ?? (issue ? `${c.key} ${issue.summary}` : c.key)
        if (issue) {
          const st = document.createElement('span')
          st.className = `cm-ev-st ${issueStatusClass(issue.category)}`
          st.textContent = issue.status
          box.append(st)
        }
        break
      }
      case 'web':
        text.textContent = c.label
        void iconOf(c.url).then((src) => {
          if (!src) return
          const img = document.createElement('img')
          img.src = src
          img.alt = ''
          ic.replaceChildren(img)
        })
        break
      case 'mail':
        text.textContent = c.label
        break
    }
    box.onmousedown = (e) => e.preventDefault()
    box.onclick = () => {
      // a known task — its card; else the page (the wheel's click — setupLinks clicks with linkInApp set)
      if (c.kind === 'jira' && issue && !linkInApp()) {
        const r = box.getBoundingClientRect()
        const path = view.state.facet(editorHost).notePath()
        window.dispatchEvent(new CustomEvent<RefCardAsk>('qa:ref-card', { detail: { path, url: noteLinkUrl({ kind: 'jira', key: c.key }), x: r.left, y: r.bottom, from: box } }))
        return
      }
      openUrl(c.url)
    }
    return box
  }
  ignoreEvent(): boolean {
    return true
  }
}
