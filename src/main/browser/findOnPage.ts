import type { WebContents } from 'electron'
import type { BrowserEmit } from '../../shared/browser'
import { showFindMarks } from './findMarks'

/**
 * Text searched on a tab's page (Ctrl+F), by Chromium's own search: every match marked, one shown, their places
 * marked at the scrollbar (findMarks); the counts go to the window as `found`. Empty text — the marks taken off.
 */
const searched = new WeakMap<WebContents, string>()
export function findOnPage(wc: WebContents, text: string, forward: boolean, next: boolean): void {
  if (!text) return stopFindOnPage(wc, 'clearSelection')
  searched.set(wc, text)
  // (Electron's `findNext`: true starts a new search — the text changed; false — the next / previous match)
  wc.findInPage(text, { forward, findNext: !next })
}
/** The search ended: the marks off (the match shown stays selected — as a browser leaves it). */
export function stopFindOnPage(wc: WebContents, how: 'keepSelection' | 'clearSelection' = 'keepSelection'): void {
  const had = searched.delete(wc)
  wc.stopFindInPage(how)
  // (a page never searched gets no script)
  if (had) showFindMarks(wc, '', 0)
}
/** A tab's search results told to the window (each final count; a new search's own start too) and marked on the page. */
export function reportFound(wc: WebContents, id: string, emit: BrowserEmit): void {
  wc.on('found-in-page', (_e, r) => {
    if (!r.finalUpdate) return
    emit('found', { id, active: r.activeMatchOrdinal, total: r.matches })
    const text = searched.get(wc)
    if (text) showFindMarks(wc, r.matches ? text : '', r.activeMatchOrdinal)
  })
}
