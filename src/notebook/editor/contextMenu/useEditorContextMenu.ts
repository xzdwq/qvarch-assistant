import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { EditorView, ViewPlugin } from '@codemirror/view'
import { canComment, newComment } from '@nb/workspace/noteComments'
import { editorHost } from '../editorHost'
import { privateText } from '../privateText'
import { isReading } from '../readingMode'
import { shownSelection } from '../shownText'
import { wordAt } from '@shared/wordAt'
import { runEdit, selectionToCode } from '../formatting'
import { setHeading, toggleLines, toggleMark } from '../toolbar/formatEdits'
import { copyLink, editLink, linkTargetAt, openLinkHere, type LinkTarget } from './linkMenu'

/**
 * The editor's right-click menu: cut / copy / paste / select all, and for a selection — «В событие» and Markdown
 * styles (code, bold, heading, list); with nothing selected «copy» takes the word clicked on; on a link drawn in place (a chip, a card) — copy, edit, open here. Its state
 * for EditorContextMenu (a popover at the click: closed by a press elsewhere, Esc, scrolling), its opening as an
 * editor extension.
 */
export type ContextAction = 'cut' | 'copy' | 'paste' | 'all' | 'event' | 'comment' | 'code' | 'bold' | 'heading' | 'list' | 'linkCopy' | 'linkEdit' | 'linkHere'

/** Open: where it was asked for, whether there is a selection, whether it may be commented (a shared note); on a link — it. */
export interface ContextMenuOpen {
  x: number
  y: number
  sel: boolean
  /** The word clicked on (copied when nothing is selected). */
  word?: string
  comment: boolean
  /** An event may be made of it (never of a document of the safe). */
  event: boolean
  /** The note is only read: what edits it is not offered. */
  readonly: boolean
  link?: LinkTarget
}

/** The word under the click (none — the click is beside the line's text). */
function wordUnder(v: EditorView, at: number | null, x: number): string | undefined {
  if (at === null) return undefined
  const line = v.state.doc.lineAt(at)
  const end = at === line.to ? v.coordsAtPos(at, -1) : null
  return end && x > end.right + 4 ? undefined : wordAt(line.text, at - line.from)
}

export function useEditorContextMenu(getView: () => EditorView | undefined, toEvent: (text: string, at: { from: number; to: number }) => void) {
  const open = ref<ContextMenuOpen>()

  // a link drawn in place lets no event through to the editor (its widget's own): its menu caught on the text's element
  const linkOpening = ViewPlugin.define((v) => {
    const onMenu = (e: MouseEvent) => {
      const link = linkTargetAt(v, e.target)
      if (!link) return
      e.preventDefault()
      open.value = { x: e.clientX, y: e.clientY, sel: false, comment: false, event: false, readonly: v.state.readOnly, link }
    }
    v.contentDOM.addEventListener('contextmenu', onMenu)
    return { destroy: () => v.contentDOM.removeEventListener('contextmenu', onMenu) }
  })

  const opening = EditorView.domEventHandlers({
    contextmenu(e, v) {
      e.preventDefault()
      // a right click outside the selection puts the cursor there (as in any text editor)
      const at = v.posAtCoords({ x: e.clientX, y: e.clientY })
      const word = wordUnder(v, at, e.clientX)
      const r = v.state.selection.main
      if (at != null && (r.empty || at < r.from || at > r.to)) v.dispatch({ selection: { anchor: at } })
      v.focus()
      open.value = { x: e.clientX, y: e.clientY, sel: !v.state.selection.main.empty, word, comment: canComment(v.state.facet(editorHost).notePath()), event: !v.state.facet(privateText), readonly: v.state.readOnly }
      return true
    },
  })
  function close(): void {
    open.value = undefined
  }
  // (as a native menu: the window left — gone)
  onMounted(() => window.addEventListener('blur', close))
  onBeforeUnmount(() => window.removeEventListener('blur', close))

  /** An action carried out; the menu closes, the focus goes back to the text. */
  function act(what: ContextAction): void {
    const v = getView()
    const { link, readonly, word } = open.value ?? {}
    close()
    if (!v) return
    const r = v.state.selection.main
    const text = isReading(v) ? shownSelection(v) : v.state.sliceDoc(r.from, r.to)
    switch (what) {
      case 'copy':
        void navigator.clipboard.writeText(r.empty ? (word ?? '') : text)
        break
      case 'cut':
        void navigator.clipboard.writeText(text)
        v.dispatch({ changes: { from: r.from, to: r.to }, selection: { anchor: r.from } })
        break
      case 'paste':
        void navigator.clipboard.readText().then((t) => {
          const cur = getView()
          if (!t || !cur) return
          const s = cur.state.selection.main
          cur.dispatch({ changes: { from: s.from, to: s.to, insert: t }, selection: { anchor: s.from + t.length }, scrollIntoView: true })
        })
        break
      case 'all':
        v.dispatch({ selection: { anchor: 0, head: v.state.doc.length } })
        break
      case 'event':
        if (text.trim()) toEvent(text.trim(), { from: r.from, to: r.to })
        return
      case 'comment':
        newComment(v.state.facet(editorHost).notePath(), r.from, r.to)
        return
      case 'bold':
        runEdit(v, toggleMark('bold'))
        break
      case 'code':
        selectionToCode(v)
        break
      case 'heading':
        runEdit(v, setHeading(2))
        break
      case 'list':
        runEdit(v, toggleLines('bullet'))
        break
      case 'linkCopy':
        if (link) copyLink(link)
        break
      case 'linkEdit':
        if (link && !readonly) editLink(v, link)
        break
      case 'linkHere':
        if (link && !readonly) openLinkHere(v, link)
        break
    }
    v.focus()
  }

  return {
    /** The menu's state and action for the EditorContextMenu component. */
    menu: reactive({ open, close, act }),
    /** Its opening on a right click — for the editor's extensions. */
    extension: [opening, linkOpening],
  }
}
export type EditorContextMenuState = ReturnType<typeof useEditorContextMenu>['menu']
