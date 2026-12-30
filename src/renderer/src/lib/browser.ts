import { onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { DEFAULT_BROWSER_SETTINGS, type Bookmark, type BrowserEventArgs, type BrowserSettings, type BrowserTab, type RecItem, type RecState } from '@shared/browser'
import { urlHost } from '@shared/url'
import { isPinned, isTabGroupColor, normalizeStrip, TAB_GROUP_COLORS, type StripPane, type TabGroup } from '@shared/browser/tabStrip'
import { DEFAULT_CHECK, type CheckProblem, type CheckState } from '@shared/check'
import type { InspectNews } from '@shared/browser/inspect/types'
import { applyInspectNews, inspectCopied, keepInspectViews } from './browserInspect'
import { storeLater } from './storedRef'

/** The browser's state from the main process: tabs, the recording, bookmarks — shared by the section and the status bar. */
export const tabs = shallowRef<BrowserTab[]>([])
export const recState = shallowRef<RecState>({ on: false, documents: false, count: 0 })
export const recItems = shallowRef<RecItem[]>([])
export const bookmarks = shallowRef<Bookmark[]>([])
export const tabsLoaded = ref(false)
export const browserSettings = shallowRef<BrowserSettings>(DEFAULT_BROWSER_SETTINGS)
export const setBrowserSettings = async (patch: Partial<BrowserSettings>): Promise<void> => void (browserSettings.value = await window.qa.browser('setSettings', patch))
/** «Проверка»: on / off, its settings, its findings. */
export const checkState = shallowRef<CheckState>({ settings: DEFAULT_CHECK, blocked: [] })
export const checkProblems = shallowRef<CheckProblem[]>([])
/** «Карта API»: its sites (host, endpoints, calls), news of it (a change) as a counter. */
export const apiMapHosts = shallowRef<Array<{ host: string; endpoints: number; calls: number; last: number }>>([])
export const apiMapTick = ref(0)
/** A handler of the browser's news: its name, then its payload (typed by BrowserEvents). */
type Listener = (...e: BrowserEventArgs) => void
const listeners = new Set<Listener>()
let started = false
export function startBrowser(): void {
  if (started) return
  started = true
  void window.qa.browser('list').then((l) => ((tabs.value = l), (tabsLoaded.value = true)))
  void window.qa.browser('settings').then((s) => (browserSettings.value = s))
  void window.qa.browser('recState').then((s) => (recState.value = s))
  void window.qa.browser('recList').then((l) => (recItems.value = l))
  void window.qa.browser('bookmarks').then((b) => (bookmarks.value = b))
  void window.qa.browser('checkState').then((s) => (checkState.value = s))
  void window.qa.browser('checkList').then((l) => (checkProblems.value = l))
  void window.qa.browser('apiMapHosts').then((h) => (apiMapHosts.value = h))
  window.qa.onBrowser((...e) => {
    const [type, p] = e
    if (Object.hasOwn(STATE_EVENTS, type)) STATE_EVENTS[type](p)
    for (const l of listeners) l(...e)
  })
}
/** The main process's news this module keeps the state of: the event → where it goes. */
const STATE_EVENTS: Record<string, (p: unknown) => void> = {
  tabs: (p) => {
    tabs.value = p as BrowserTab[]
    keepInspectViews(new Set(tabs.value.map((t) => t.id)))
  },
  rec: (p) => {
    const r = p as { state: RecState; items: RecItem[] }
    recState.value = r.state
    recItems.value = r.items
  },
  bookmarks: (p) => (bookmarks.value = p as Bookmark[]),
  settings: (p) => (browserSettings.value = p as BrowserSettings),
  check: (p) => {
    const c = p as { state: CheckState; problems: CheckProblem[] }
    checkState.value = c.state
    checkProblems.value = c.problems
  },
  apimap: (p) => {
    apiMapHosts.value = (p as { hosts: typeof apiMapHosts.value }).hosts
    apiMapTick.value++
  },
  // a tab the app opened (a recording, a link, a trace): shown in the current pane
  activate: (p) => placeTab(bLayout.cur, (p as { id: string }).id),
  inspect: (p) => applyInspectNews(p as InspectNews),
  inspectCopied: (p) => inspectCopied(p as { what: string; chars?: number; error?: string }),
}
/** The browser's other news (a tab opened by a page, a key in a page, a sign-in asked…). */
export function onBrowserEvent(l: Listener): void {
  startBrowser()
  onMounted(() => listeners.add(l))
  onBeforeUnmount(() => listeners.delete(l))
}

// ---------- the panes: one or two, each with its own tabs (like the terminal / the notebook) ----------
/** A pane: its tabs in order, the shown one, its pinned tabs and groups (shared/browser/tabStrip keeps their rules). */
export interface BPane extends StripPane {
  id: string
}
export interface BLayout {
  panes: BPane[]
  cur: number
  split: number
}
const KEY = 'qa.browser.layout'
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
/** A pane as kept (anything): its lists made lists, its groups whole (a broken one dropped). */
function sanePane(raw: unknown): BPane {
  const p = (raw ?? {}) as Record<string, unknown>
  const groups = (Array.isArray(p.groups) ? p.groups : []).flatMap((g: Record<string, unknown> | null): TabGroup[] =>
    g && typeof g.id === 'string' ? [{ id: g.id, name: typeof g.name === 'string' ? g.name : '', color: isTabGroupColor(g.color) ? g.color : TAB_GROUP_COLORS[0], tabs: strings(g.tabs), ...(typeof g.last === 'string' ? { last: g.last } : {}), ...(g.folded === true ? { folded: true } : {}) }] : [],
  )
  return { id: typeof p.id === 'string' ? p.id : `p${Date.now()}`, tabs: strings(p.tabs), ...(typeof p.active === 'string' ? { active: p.active } : {}), pinned: strings(p.pinned), groups }
}
function readLayout(): BLayout {
  const def: BLayout = { panes: [{ id: 'p1', tabs: [] }], cur: 0, split: 0.5 }
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<BLayout> | null
    if (!Array.isArray(v?.panes) || !v.panes.length) return def
    return { ...def, ...v, panes: v.panes.map(sanePane), cur: Math.min(v.cur ?? 0, v.panes.length - 1) }
  } catch {
    return def
  }
}
export const bLayout = reactive<BLayout>(readLayout())
storeLater(KEY, bLayout)
// the strips' rules kept whatever changed a pane (a tab opened, closed, moved, shown): pinned first, groups together,
// each group's last shown tab (a rule rewrites a list only when it changes — no loop)
watch(
  () => JSON.stringify(bLayout.panes.map((p) => [p.tabs, p.active, p.pinned, p.groups?.map((g) => [g.id, g.tabs, g.last])])),
  () => bLayout.panes.forEach(normalizeStrip),
  { immediate: true },
)
/** The tabs follow the pages: closed ones go, ones nobody shows join the current pane, an empty second pane goes. */
export function syncLayout(list: BrowserTab[], adopt = true): void {
  const ids = new Set(list.map((t) => t.id))
  for (const p of bLayout.panes) {
    p.tabs = p.tabs.filter((t) => ids.has(t))
    if (!p.active || !p.tabs.includes(p.active)) p.active = p.tabs[p.tabs.length - 1]
  }
  if (!adopt) return
  const shown = new Set(bLayout.panes.flatMap((p) => p.tabs))
  const cur = bLayout.panes[bLayout.cur] ?? bLayout.panes[0]
  for (const t of list) if (!shown.has(t.id)) cur.tabs.push(t.id)
  if (!cur.active) cur.active = cur.tabs[0]
  if (bLayout.panes.length > 1) {
    const i = bLayout.panes.findIndex((p) => !p.tabs.length)
    if (i >= 0) {
      bLayout.panes.splice(i, 1)
      bLayout.cur = 0
    }
  }
}
/** A tab into a pane (next to its active one, or right after `after`), made active. */
/**
 * A tab shown in a pane: next to `after` (a page's link — by the tab that opened it), at `index`, else at the end (a
 * new tab, as in any browser); one in that pane already keeps its place.
 */
export function placeTab(pi: number, id: string, after?: string, index?: number): void {
  const p = bLayout.panes[pi] ?? bLayout.panes[0]
  if (after === undefined && index === undefined && p.tabs.includes(id)) {
    p.active = id
    bLayout.cur = bLayout.panes.indexOf(p)
    return
  }
  for (const x of bLayout.panes) x.tabs = x.tabs.filter((t) => t !== id)
  const next = after === undefined ? -1 : p.tabs.indexOf(after)
  const at = next >= 0 ? next + 1 : index !== undefined ? Math.min(Math.max(0, index), p.tabs.length) : p.tabs.length
  p.tabs.splice(at, 0, id)
  p.active = id
  bLayout.cur = bLayout.panes.indexOf(p)
}
/** An open tab shown where it is (one in no pane yet — in the current one); no such tab — an error. */
export function showTab(id: string): void {
  const pane = bLayout.panes.findIndex((p) => p.tabs.includes(id))
  if (pane < 0 && !tabs.value.some((t) => t.id === id)) throw new Error('такой вкладки уже нет')
  placeTab(pane < 0 ? bLayout.cur : pane, id)
}
export function moveTab(from: number, id: string, to: number, index: number): void {
  const a = bLayout.panes[from]
  const b = bLayout.panes[to]
  if (!a || !b) return
  const i = a.tabs.indexOf(id)
  if (i < 0) return
  a.tabs.splice(i, 1)
  if (a === b) b.tabs.splice(index > i ? index - 1 : index, 0, id)
  else {
    b.tabs.splice(Math.min(index, b.tabs.length), 0, id)
    // a pinned tab stays pinned in the other pane (its group stays behind: groups are a pane's own)
    if (isPinned(a, id)) b.pinned = [...(b.pinned ?? []), id]
    if (a.active === id) a.active = a.tabs[Math.min(i, a.tabs.length - 1)]
  }
  b.active = id
  bLayout.cur = to
  if (!a.tabs.length && bLayout.panes.length > 1 && a !== b) {
    bLayout.panes.splice(from, 1)
    bLayout.cur = 0
  }
}
export function splitWith(from: number, id: string, side: 'left' | 'right'): void {
  if (bLayout.panes.length > 1 || bLayout.panes[from].tabs.length < 2) return
  const pane: BPane = { id: `p${Date.now()}`, tabs: [] }
  if (side === 'right') {
    bLayout.panes.push(pane)
    moveTab(from, id, 1, 0)
  } else {
    bLayout.panes.unshift(pane)
    moveTab(from + 1, id, 0, 0)
  }
}

/**
 * The mark of a part of the window's layout that is shown over a page while it is there (a tab's drop zones while a
 * tab is dragged): the layer above the pages shows it too (lib/popMirror).
 */
export const POP_MIRROR = 'data-pop-mirror'
/**
 * What of the app is over the pages now — a dialog or a menu teleported into <body>, a marked part of the layout
 * (POP_MIRROR): the native pages would hide it, so it is shown in the layer above them (lib/popMirror). The pages
 * themselves stay as they are, live.
 */
export function useOverPages(pages: () => Element[]) {
  const over = shallowRef<HTMLElement[]>([])
  let mo: MutationObserver | undefined
  let raf = 0
  /** Over a page (its native view): only then it needs the layer — a menu beside it needs nothing. */
  const overPage = (el: HTMLElement, part = false) => {
    // (a popover not placed yet — no position of its own, or not shown: it covers nothing; placed a frame later, it is
    // looked at again; a marked part of the layout stands where its layout puts it)
    const cs = getComputedStyle(el)
    if ((!part && cs.position !== 'fixed' && cs.position !== 'absolute') || cs.visibility === 'hidden' || cs.display === 'none') return false
    const r = el.getBoundingClientRect()
    return pages().some((p) => {
      const q = p.getBoundingClientRect()
      return r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top
    })
  }
  const check = () => {
    raf = 0
    const app = document.getElementById('app')
    const outside = [...document.body.children].filter((el): el is HTMLElement => el !== app && el instanceof HTMLElement && el.tagName !== 'SCRIPT')
    const pops = outside.filter((el) => el.getClientRects().length > 0 && !el.classList.contains('bv-ignore'))
    // (the marked parts anywhere in the layout; not inside a popover: it goes whole)
    const marked = [...document.querySelectorAll<HTMLElement>(`[${POP_MIRROR}]`)].filter((el) => el.getClientRects().length > 0 && !pops.some((p) => p.contains(el)))
    const next = [...pops.filter((el) => overPage(el)), ...marked.filter((el) => overPage(el, true))]
    if (next.length !== over.value.length || next.some((el, i) => el !== over.value[i])) over.value = next
    // (a popover placed a frame after it appears, moved with its button — looked at again while one is open)
    if (pops.length || marked.length) setTimeout(schedule, 150)
  }
  const schedule = () => (raf ||= requestAnimationFrame(check))
  onMounted(() => {
    mo = new MutationObserver(schedule)
    mo.observe(document.body, { childList: true })
    check()
  })
  onBeforeUnmount(() => {
    mo?.disconnect()
    if (raf) cancelAnimationFrame(raf)
  })
  return { over, recheck: schedule }
}

/** A host of a URL (or the URL itself). */
export const hostOf = (url: string): string => urlHost(url, url)
