import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { browserId, cleanSession, isPinned, mergeStrip, normalizeStrip, type BrowserSession, type SessionPane } from '@shared/browser'
import { shortcutLetter } from '@shared/browser/shortcutKey'
import { bLayout, placeTab, syncLayout, tabs, tabsLoaded, type BPane } from '../../lib/browser'
import { debounced } from '../../lib/later'
import { STORE_DELAY_MS } from '../../lib/storedRef'

/** A pane's pinned tabs and groups as kept: by the tabs' places (the tabs get new ids on the next run). */
function keptStrip(p: BPane): Pick<SessionPane, 'pinned' | 'groups'> {
  const at = (id: string) => p.tabs.indexOf(id)
  const pinned = (p.pinned ?? []).map(at).filter((i) => i >= 0)
  const groups = (p.groups ?? []).map((g) => ({ name: g.name, color: g.color, tabs: g.tabs.map(at).filter((i) => i >= 0), ...(g.folded ? { folded: true } : {}) })).filter((g) => g.tabs.length)
  return { ...(pinned.length ? { pinned } : {}), ...(groups.length ? { groups } : {}) }
}
/** A kept pane's pinned tabs and groups put back on its tabs made again (each group opens on its first tab). */
function restoreStrip(p: BPane, kept: SessionPane): void {
  const idAt = (i: number) => p.tabs[i]
  p.pinned = (kept.pinned ?? []).map(idAt).filter(Boolean)
  p.groups = (kept.groups ?? []).map((g) => ({ id: browserId(), name: g.name, color: g.color, tabs: g.tabs.map(idAt).filter(Boolean), ...(g.folded ? { folded: true } : {}) }))
  normalizeStrip(p)
}

/** Where the open tabs were kept before main kept them: read once (then main has them) and dropped. */
const LEGACY_SESSION = 'qa.browser.session'
function legacySession(): BrowserSession | undefined {
  try {
    const v = JSON.parse(localStorage.getItem(LEGACY_SESSION) ?? 'null') as { panes?: unknown[]; active?: unknown[] } | null
    localStorage.removeItem(LEGACY_SESSION)
    return cleanSession({ panes: v?.panes?.map((urls, i) => ({ urls, active: v.active?.[i] })) })
  } catch {
    return undefined
  }
}
export const isBlank = (url?: string) => !url || url === 'about:blank'

/**
 * The section's tabs in one or two panes (each pane its own tabs, like the terminal): made, closed, shown, the
 * panes split and joined; the session remembered and opened again; the section's own keys.
 */
export function useBrowserTabs(deps: { active: () => boolean; focusUrl: (pi: number) => Promise<void> }) {
  const byId = (id?: string) => tabs.value.find((t) => t.id === id)
  /** A pane shows its page (a tab with an address, opened fine); else the start page / the error. */
  const pageShown = (id?: string) => {
    const t = byId(id)
    return !!t && !isBlank(t.url) && !t.error
  }
  let making = 0
  watch([tabs, tabsLoaded], ([list, ok]) => ok && syncLayout(list, !making), { immediate: true })
  const curId = computed(() => bLayout.panes[bLayout.cur]?.active)
  async function newTab(pi = bLayout.cur, url?: string, after?: string): Promise<string> {
    making++
    try {
      const t = await window.qa.browser('create', url)
      placeTab(Math.min(pi, bLayout.panes.length - 1), t.id, after)
      if (!url) await deps.focusUrl(Math.min(pi, bLayout.panes.length - 1))
      return t.id
    } finally {
      making--
    }
  }
  /**
   * A tab closed by the person: main keeps it with its place («Недавно закрытые», Ctrl+Shift+T). A pinned one is not
   * closed (the cross, the middle button, Ctrl+W alike) — unpinned first.
   */
  function closeTab(id: string): void {
    const pi = paneOf(id)
    if (pi >= 0 && isPinned(bLayout.panes[pi], id)) return
    void window.qa.browser('close', id, pi >= 0 ? { pane: pi, index: bLayout.panes[pi].tabs.indexOf(id) } : undefined)
  }
  /**
   * A closed tab opened again where it was (its pane gone — in the current one): the one named, or the last closed.
   * (main keeps the list: it outlives the section's leaving and the app's restart)
   */
  async function reopenTab(closedId?: string): Promise<void> {
    const c = await window.qa.browser('takeClosed', closedId)
    if (!c) return
    making++
    try {
      const t = await window.qa.browser('create', c.url)
      const pi = c.pane !== undefined && bLayout.panes[c.pane] ? c.pane : bLayout.cur
      placeTab(pi, t.id, undefined, c.pane === pi ? c.index : undefined)
    } finally {
      making--
    }
  }
  let restored = false
  // no tab left (all closed) — a blank one
  watch(
    () => tabsLoaded.value && !tabs.value.length && !making,
    (empty) => empty && restored && void newTab(0),
  )
  // the last run's tabs opened again — once a run (main gives them once: a window reloaded finds its tabs open)
  onMounted(async () => {
    // (the old place read and dropped either way: a window reloaded later must not find it)
    const legacy = legacySession()
    const saved = (await window.qa.browser('takeSession')) ?? legacy
    const list = await window.qa.browser('list')
    if (!saved && list.length) return void (restored = true)
    making++
    try {
      bLayout.panes.splice(0, bLayout.panes.length, { id: 'p1', tabs: [] })
      bLayout.cur = 0
      const panes = saved?.panes ?? (list.length ? [] : [{ urls: [''], active: 0 }])
      for (let pi = 0; pi < panes.length; pi++) {
        if (pi > 0) bLayout.panes.push({ id: `p${Date.now()}`, tabs: [] })
        for (const url of panes[pi].urls) {
          const t = await window.qa.browser('create', isBlank(url) ? undefined : url)
          placeTab(pi, t.id)
        }
        const p = bLayout.panes[pi]
        p.active = p.tabs[Math.min(panes[pi].active, p.tabs.length - 1)]
        restoreStrip(p, panes[pi])
      }
      // tabs the app opened before the section was shown (a link from a note, a trace): after them, the last one shown
      for (const t of list) placeTab(0, t.id)
      bLayout.cur = 0
    } finally {
      making--
      restored = true
    }
  })
  // the open tabs kept by main as they change (main hears it only after the last run's were taken, not while quitting;
  // an extension's page shown as a tab comes back as that page: main shows the one it keeps, never a second copy)
  // (sent once the tabs stop changing — a tab dragged along the strip is one save; only what is kept counts: the
  // split's width is not part of it)
  const sessionPanes = (): SessionPane[] => bLayout.panes.map((p) => ({ urls: p.tabs.map((id) => byId(id)?.url ?? ''), active: Math.max(0, p.tabs.indexOf(p.active ?? '')), ...keptStrip(p) }))
  const saveSession = debounced(() => restored && void window.qa.browser('saveSession', { panes: sessionPanes() }), STORE_DELAY_MS)
  watch(() => JSON.stringify(sessionPanes()), () => saveSession())
  onBeforeUnmount(() => saveSession.flush())
  function show(pi: number, id: string): void {
    bLayout.panes[pi].active = id
    bLayout.cur = pi
  }
  /** A tab's page takes the keyboard (a start page / an error has none — the window keeps it). */
  function focusPage(id: string): void {
    if (pageShown(id)) window.qa.browser('focusPage', id)
  }
  async function toggleSplit(): Promise<void> {
    if (bLayout.panes.length > 1) {
      const [a, b] = bLayout.panes
      for (const t of b.tabs) if (!a.tabs.includes(t)) a.tabs.push(t)
      mergeStrip(a, b)
      bLayout.panes.splice(1, 1)
      bLayout.cur = 0
      return
    }
    bLayout.panes.push({ id: `p${Date.now()}`, tabs: [] })
    making++
    try {
      await newTab(1)
    } finally {
      making--
    }
  }
  const paneOf = (id: string) => bLayout.panes.findIndex((p) => p.tabs.includes(id))
  /** A link from a bookmark / the start page: into the current tab (or a new one). */
  function openUrl(url: string, inNew = false): void {
    const id = curId.value
    if (!id || inNew) void newTab(bLayout.cur, url)
    else window.qa.browser('go', id, url)
  }
  // keys of the section itself (the pages send theirs from the main process)
  /** Ctrl + a key: a new tab, the tab closed (when there is one), the address line. */
  const CTRL_KEYS: Record<string, (e: KeyboardEvent) => void> = {
    t: (e) => (e.preventDefault(), void (e.shiftKey ? reopenTab() : newTab())),
    w: (e) => {
      if (!curId.value) return
      e.preventDefault()
      closeTab(curId.value)
    },
    l: (e) => (e.preventDefault(), void deps.focusUrl(bLayout.cur)),
  }
  function onKey(e: KeyboardEvent): void {
    if (!deps.active() || !(e.ctrlKey || e.metaKey)) return
    // (a letter by its place: Ctrl+Shift+T works in a Russian layout too)
    const k = shortcutLetter(e.key, e.code)
    if (Object.hasOwn(CTRL_KEYS, k)) CTRL_KEYS[k](e)
  }
  onMounted(() => window.addEventListener('keydown', onKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
  return { byId, isBlank, pageShown, curId, newTab, closeTab, reopenTab, show, focusPage, toggleSplit, paneOf, openUrl }
}
