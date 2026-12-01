import { nextTick, onBeforeUnmount, onMounted, reactive, watch } from 'vue'
import { shortcutLetter } from '@shared/browser/shortcutKey'
import { bLayout } from '../../lib/browser'
import type { useBrowserTabs } from './useBrowserTabs'

type Tabs = Pick<ReturnType<typeof useBrowserTabs>, 'byId' | 'pageShown' | 'focusPage'>

/**
 * Ctrl+F: text searched on a pane's page — its bar under the address line (a page is a native layer: nothing of the
 * window can stand over it), every match marked, Enter / Shift+Enter — the next / previous one, Esc — closed, the
 * page takes the keyboard back. One search at a time, on the tab it was opened on: another tab shown there — it ends;
 * the page loaded anew — searched again.
 */
export function useFindInPage(deps: Tabs & { active: () => boolean }) {
  const find = reactive({ pane: undefined as string | undefined, tab: '', text: '', active: 0, total: 0 })
  const inputs = new Map<string, HTMLInputElement>()

  function search(forward: boolean, next: boolean): void {
    if (!find.text) find.active = find.total = 0
    void window.qa.browser('find', find.tab, find.text, forward, next)
  }
  /**
   * Ctrl+F: the bar opened on a pane's shown page, the cursor in it; open already on that page — closed. Text selected
   * on the page becomes what is searched, at once (as in any browser); none — the last text searched again.
   */
  async function openFind(pi: number): Promise<void> {
    const p = bLayout.panes[pi]
    const tab = p?.active
    if (!p || !tab || !deps.pageShown(tab)) return
    // open on this tab already: Ctrl+F again closes it (the page takes the keyboard back)
    if (find.pane === p.id && find.tab === tab) return closeFind()
    if (find.pane && find.tab !== tab) void window.qa.browser('findStop', find.tab)
    const again = find.tab === tab && !!find.text
    find.pane = p.id
    find.tab = tab
    const selectAll = () =>
      void nextTick(() => {
        const el = inputs.get(p.id)
        // (a key from a page: main gave the window the keyboard first — PAGE_KEY_TAKES_KEYBOARD)
        el?.focus()
        el?.select()
      })
    selectAll()
    const typedBefore = find.text
    const picked = await window.qa.browser('selectionText', tab).catch(() => '')
    // (closed, moved to another tab or typed into meanwhile: what happened since wins)
    if (find.pane !== p.id || find.tab !== tab || find.text !== typedBefore) return
    if (picked && picked !== find.text) {
      find.text = picked
      search(true, false)
      return selectAll()
    }
    if (again || picked) search(true, false)
  }
  /** The bar closed (`back` — the page takes the keyboard). */
  function closeFind(back = true): void {
    if (!find.pane) return
    void window.qa.browser('findStop', find.tab)
    find.pane = undefined
    find.active = find.total = 0
    if (back) deps.focusPage(find.tab)
  }
  function onFindInput(text: string): void {
    find.text = text
    search(true, false)
  }
  function onFindKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') return (e.preventDefault(), closeFind())
    if (e.key !== 'Enter') return
    e.preventDefault()
    step(!e.shiftKey)
  }
  /** The next / previous match (Enter, Shift+Enter, the buttons). */
  function step(forward: boolean): void {
    if (find.text) search(forward, true)
  }

  // another tab shown in the pane (or the tab closed): the search ends there
  watch(
    () => bLayout.panes.find((p) => p.id === find.pane)?.active,
    (tab) => find.pane && tab !== find.tab && closeFind(false),
  )
  // the page loaded anew (a link, a reload): searched again
  watch(
    () => deps.byId(find.tab)?.loading,
    (loading, was) => find.pane && was && !loading && find.text && search(true, false),
  )
  /** The counts of the tab searched (main's `found`). */
  function onFound(p: { id: string; active: number; total: number }): void {
    if (p.id !== find.tab) return
    find.active = p.active
    find.total = p.total
  }
  // Ctrl+F in the window (the address line, the bars); a page's own comes from main
  function onKey(e: KeyboardEvent): void {
    if (!deps.active() || !(e.ctrlKey || e.metaKey) || e.altKey || shortcutLetter(e.key, e.code) !== 'f') return
    e.preventDefault()
    void openFind(bLayout.cur)
  }
  onMounted(() => window.addEventListener('keydown', onKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
  return { find, inputs, openFind, closeFind, onFindInput, onFindKey, step, onFound }
}
