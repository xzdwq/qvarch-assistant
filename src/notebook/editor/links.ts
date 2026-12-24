import { EditorView } from '@codemirror/view'
import { openUrl } from '@renderer/lib/links'
import { filterByTag } from '@nb/workspace/tagFilter'
import { editorHost } from './editorHost'
import { WIKI_LINK } from './livePreview'
import { opensLink } from './linkClick'
import { isReading } from './readingMode'

/**
 * Clicks on what is rendered (linkClick: a plain click — the caret, to edit): Ctrl+click or the wheel's opens a link
 * in the app's browser, [[a note]] — the note (the reading mode — a plain click does); Ctrl+click on a #tag filters the tree by it, on a raw [[link]] opens it.
 */
/** The drawn link pressed opened (none there — false). */
function openDrawn(e: MouseEvent, v: EditorView): boolean {
  const el = e.target as HTMLElement
  const url = el.closest<HTMLElement>('.cm-lp-link')?.dataset.url
  const wiki = el.closest<HTMLElement>('.cm-wiki')?.dataset.wiki
  if (!url && !wiki) return false
  e.preventDefault()
  if (url) openUrl(url, true)
  else v.state.facet(editorHost).openWiki(wiki!)
  return true
}

export const linkClicks = EditorView.domEventHandlers({
  // the reading mode: a plain click opens (not one that ends choosing a text)
  click(e, v) {
    return isReading(v) && !opensLink(e) && !!getSelection()?.isCollapsed && openDrawn(e, v)
  },
  mousedown(e, v) {
    if (e.button === 2 || !opensLink(e)) return false
    if (openDrawn(e, v)) return true
    const el = e.target as HTMLElement
    const host = v.state.facet(editorHost)
    // Ctrl+click on a #tag: the tree shows the notes of the tag
    const tag = el.closest<HTMLElement>('.cm-tag')?.dataset.tag
    if (tag) {
      e.preventDefault()
      filterByTag(tag)
      return true
    }
    const pos = v.posAtCoords({ x: e.clientX, y: e.clientY })
    if (pos == null) return false
    const line = v.state.doc.lineAt(pos)
    WIKI_LINK.lastIndex = 0
    let w: RegExpExecArray | null
    while ((w = WIKI_LINK.exec(line.text))) {
      const a = line.from + w.index
      if (pos >= a && pos <= a + w[0].length) {
        e.preventDefault()
        host.openWiki(w[1].split('|')[0])
        return true
      }
    }
    return false
  },
})
