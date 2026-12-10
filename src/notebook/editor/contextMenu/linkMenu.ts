import { Transaction } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { blockUnderLine, LINK_ATTR, linkAddress, linkEditPos } from '@shared/notebook/linkActions'
import { browserBlockMd } from '@nb/blocks/browser/model'
import { commandContext } from '../commandMenu/commandContext'
import { COMPONENT_INPUT, editorHost } from '../editorHost'

/**
 * A link drawn as a chip or a card (its element marked `data-link-url`): what its right-click menu acts on and
 * does — copy its address, edit it, open it in a browser block under it.
 */

/** The link a menu was opened on: its address and where its drawing starts in the text. */
export interface LinkTarget {
  url: string
  at: number
}

/** The link under a right click, if the click was on one drawn in place. */
export function linkTargetAt(v: EditorView, target: EventTarget | null): LinkTarget | undefined {
  const el = (target as HTMLElement | null)?.closest?.<HTMLElement>(`[${LINK_ATTR}]`)
  const url = el?.getAttribute(LINK_ATTR)
  if (!el || !url || !v.contentDOM.contains(el)) return undefined
  return { url, at: v.posAtDOM(el) }
}

export function copyLink(t: LinkTarget): void {
  void navigator.clipboard.writeText(linkAddress(t.url))
}

/** The cursor at the link's start: it shows as its text, to be edited (the text may have changed meanwhile). */
export function editLink(v: EditorView, t: LinkTarget): void {
  const at = Math.min(t.at, v.state.doc.length)
  const pos = linkEditPos(at, v.state.doc.lineAt(at))
  v.dispatch({ selection: { anchor: pos }, scrollIntoView: true })
}

/** A browser block opening the link, put under the link's line (named as the note's next free browser). */
export function openLinkHere(v: EditorView, t: LinkTarget): void {
  const doc = v.state.doc
  const line = doc.lineAt(Math.min(t.at, doc.length))
  const name = commandContext(v, v.state.facet(editorHost).notePath(), '').freeName('browser', true)
  const { at, insert } = blockUnderLine(line, line.number === doc.lines, browserBlockMd(name, t.url))
  v.dispatch({ changes: { from: at, insert }, annotations: Transaction.userEvent.of(COMPONENT_INPUT), effects: EditorView.scrollIntoView(at + 2, { y: 'nearest' }) })
}
