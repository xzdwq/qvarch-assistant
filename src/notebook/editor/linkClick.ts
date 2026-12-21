import type { EditorView } from '@codemirror/view'
import { linkInApp } from '@renderer/lib/links'

/**
 * How a note's links take a click, all alike (a link in text, a chip, a card, a [[note]]): a plain click puts the
 * caret into it — its text shown to edit; Ctrl+click (Cmd on a Mac) or the wheel's click opens it (a page — in the
 * app's browser). A Jira task: a plain click — its card instead (never its text).
 */

/** The click asks to open the link (not to edit it). */
export const opensLink = (e: MouseEvent): boolean => e.ctrlKey || e.metaKey || e.button === 1 || linkInApp()

/** A drawn link's text shown to edit: the caret at it, the editor focused. */
export function caretInto(view: EditorView, dom: HTMLElement): void {
  const pos = view.posAtDOM(dom)
  view.dispatch({ selection: { anchor: pos } })
  view.focus()
}

/** The hint of a drawn link: what it is, and how it is opened. */
export const openHint = (what: string): string => `${what}\nCtrl+щелчок — открыть · щелчок — править`

/** The hint of a Jira task drawn in a note: a click — its card; Ctrl+click — the browser. */
export const jiraHint = (key: string, site: boolean): string =>
  `Задача Jira ${key}\nщелчок — карточка задачи · Ctrl+щелчок — ${site ? 'открыть во встроенном браузере' : 'адрес Jira не задан (Настройки → Jira)'}`
