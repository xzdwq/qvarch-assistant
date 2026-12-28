import { watch } from 'vue'
import type { Terminal } from '@xterm/xterm'
import { SearchAddon, type ISearchOptions } from '@xterm/addon-search'
import { FIND_LIMIT, findProblem, NOTHING_FOUND, type TermFindQuery, type TermFound } from '@shared/terminalFind'
import { findLook } from '../lib/terminal'
import { themeVersion } from '../lib/themeSignal'

/**
 * The search in one terminal's output, by the query it is given (none — the search is elsewhere or closed: its marks
 * go). Every match is marked, the current one is xterm's selection too — so it is told from the person's own
 * selection (`dropMatch`): Ctrl+C must stop the command, Backspace erase a letter, not act on a found word. New output
 * is searched by the addon itself, the view staying where it is.
 */
export function useTermSearch(deps: { query: () => TermFindQuery | undefined; found: (r: TermFound) => void }) {
  let term: Terminal | undefined
  let addon: SearchAddon | undefined
  /** The selection shown is the current match. */
  let matchSelected = false

  function attach(t: Terminal): void {
    term = t
    addon = new SearchAddon({ highlightLimit: FIND_LIMIT })
    t.loadAddon(addon)
    t.onSelectionChange(() => (matchSelected = false))
    // (told after the match is selected)
    addon.onDidChangeResults((r) => {
      matchSelected = t.hasSelection()
      if (deps.query()) deps.found({ index: r.resultIndex, count: r.resultCount })
    })
    refresh()
  }
  const optionsOf = (q: TermFindQuery): ISearchOptions => ({ caseSensitive: q.matchCase, regex: q.regex, decorations: findLook() })

  /** The marks made anew (the terminal joined the search, its theme or its screen changed); the view stays. */
  function refresh(): void {
    search(true)
  }
  /** The query searched from the current match up (none — from the bottom, the newest output). */
  function search(keepView: boolean): void {
    if (!term || !addon) return
    // (forgets the last text too: the same one is marked again, the current match stays current)
    addon.clearDecorations()
    const q = deps.query()
    if (!q) return dropMatch()
    if (!q.text || findProblem(q)) {
      dropMatch()
      return deps.found(NOTHING_FOUND)
    }
    const at = term.buffer.active.viewportY
    addon.findPrevious(q.text, optionsOf(q))
    if (keepView) term.scrollToLine(at)
  }
  /** To the next match: up — an older one, down — a newer one; past the last — round again. */
  function step(dir: 'up' | 'down'): void {
    const q = deps.query()
    if (!addon || !q?.text || findProblem(q)) return
    if (dir === 'up') addon.findPrevious(q.text, optionsOf(q))
    else addon.findNext(q.text, optionsOf(q))
  }
  /** The current match no longer selected (its mark stays); the person's own selection is left alone. */
  function dropMatch(): void {
    if (matchSelected) term?.clearSelection()
    matchSelected = false
  }
  /** The text the person selected (a found match is not one). */
  const ownSelection = (): string => (matchSelected ? '' : (term?.getSelection() ?? ''))

  // (another text or option — to its match; the search came here from another terminal — nothing moves)
  watch(deps.query, (q, was) => search(!q || !was))
  watch(themeVersion, refresh)
  return { attach, refresh, step, dropMatch, ownSelection }
}
