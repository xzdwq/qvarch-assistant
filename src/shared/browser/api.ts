import type { TabStats } from './tabStats'
import type { FreedMemory } from './pageMemory'
import type { ApiEndpoint } from '../apiMap'
import type { CheckProblem, CheckSettings, CheckState } from '../check'
import type { ExtensionEvents } from '../extensions/api'
import type { DeviceMode } from './devices'
import type { InspectNews, InspectReq, InspectView } from './inspect/types'
import type { ImportSource } from './browserImport'
import type { PwRecState, RecFull, RecItem, RecState } from './recording'
import type { BrowserSession } from './session'
import type { ClosedPlace, ClosedTab } from './closedTabs'
import type { Bookmark, BrowserSettings, BrowserTab, CertInfo, PasswordInfo, Visit } from './tabs'
import type { DownloadState, NavAction, PageKeyCommand, PwAnswer } from './constants'
import type { FolderAnchor, FolderMenuPick } from './bookmarkMenu'
import type { PageShot, ShotArea } from './shot/shotPlan'

/** A text field as its right-click menu needs it: what of its editing can be done now. */
export interface FieldEditState {
  canUndo: boolean
  hasSelection: boolean
  hasText: boolean
}

/** An «Карта API» site as its list shows it. */
export type ApiMapHost = { host: string; endpoints: number; calls: number; last: number }

/** The browser's news to the window, by name → what it carries (one map: the main side's emit and the window's handlers). */
export interface BrowserEvents extends ExtensionEvents {
  tabs: BrowserTab[]
  /** A tab the app opened (a recording, a link, a run): shown in the current pane. */
  activate: { id: string }
  /** A page opened a tab (target=_blank): next to it. */
  opened: { id: string; opener: string }
  /** A page took the focus (a click on it). */
  pageFocus: { id: string }
  /** A key pressed in a page that is the section's own. */
  key: { id: string; key: PageKeyCommand }
  /** A site asks to sign in (Windows / basic auth). */
  login: { reqId: string; tabId: string; host: string; realm: string }
  download: { name: string; path: string; state: DownloadState }
  settings: BrowserSettings
  bookmarks: Bookmark[]
  /**
   * A bookmark dragged out of a folder's popup: the pointer's point in the window (none — not over it), `drop` — let
   * go there.
   */
  folderDrag: { id: string; at?: { x: number; y: number }; drop: boolean }
  /** A pick in a folder's popup done with the popup left open (the wheel's click). */
  folderPick: FolderMenuPick
  /** The history changed (the window reads it again if shown). */
  history: null
  /** The tabs the person closed, newest first (a tab closed or opened again). */
  closed: ClosedTab[]
  /** A search on a tab's page: the match shown (from 1; 0 — none) of how many. */
  found: { id: string; active: number; total: number }
  rec: { state: RecState; items: RecItem[] }
  /** The requests' recording could not start in a tab. */
  recError: string
  /** A tab's device mode could not be applied. */
  deviceError: string
  pwrec: PwRecState | undefined
  /** A page's login sent: keep it? */
  pwAsk: { askId: string; origin: string; username: string; update: boolean }
  passwords: PasswordInfo[]
  check: { state: CheckState; problems: CheckProblem[] }
  apimap: { hosts: ApiMapHost[] }
  /** The inspector of a tab: its changed groups, its passport, on / off. */
  inspect: InspectNews
  /** An element copied from the page's menu (or why not). */
  inspectCopied: { tabId: string; what: string; chars?: number; error?: string }
}
export type BrowserEventName = keyof BrowserEvents
/** One event as the IPC carries it: its name, then its payload (a callback's parameters narrow by the name). */
export type BrowserEventArgs = { [K in BrowserEventName]: [type: K, payload: BrowserEvents[K]] }[BrowserEventName]
/** The main side's sender of the browser's news. */
export type BrowserEmit = <K extends BrowserEventName>(type: K, payload: BrowserEvents[K]) => void
/** A window's handlers of some of the browser's news: each named one handled, its payload typed. */
export type BrowserEventTable<K extends BrowserEventName> = { [P in K]: (payload: BrowserEvents[P]) => void }
/** An event given to its handler in a table (one not in the table — nothing). */
export function dispatchBrowserEvent<K extends BrowserEventName>(table: BrowserEventTable<K>, ...[type, payload]: BrowserEventArgs): void {
  if (!Object.hasOwn(table, type)) return
  // (the name and the payload come as a pair: the handler of this name takes this payload)
  ;(table[type as K] as (p: BrowserEvents[BrowserEventName]) => void)(payload)
}

/** What the window may ask the browser for (one IPC channel, the method's name first). */
export interface BrowserApi {
  /** Recording a scenario: a new tab at `url`; its clicks and typing become Playwright lines. */
  pwRecStart(note: string, key: string, url: string, screen?: { w: number; h: number }): BrowserTab
  /** Recording stopped: what was recorded (cancelled — nothing). */
  pwRecStop(cancel?: boolean): Promise<{ note: string; key: string; url: string; lines: string[] } | undefined>
  pwRecState(): PwRecState | undefined
  list(): BrowserTab[]
  /** The tabs open when the app last closed — given once a run (to open them again), later none. */
  takeSession(): BrowserSession | undefined
  /** The open tabs now (kept for the next run; heard only after the last ones were taken, and not while closing). */
  saveSession(s: BrowserSession): void
  create(url?: string, opener?: string): BrowserTab
  /** A tab closed; `place` — the person closed it there (it goes to «Недавно закрытые»). */
  close(id: string, place?: ClosedPlace): void
  /** The tabs the person closed, newest first. */
  closedTabs(): ClosedTab[]
  /** One closed tab taken to open again (none named — the last closed). */
  takeClosed(id?: string): ClosedTab | undefined
  /** Text searched on a tab's page: a new search (`next` false) or the next / previous match. */
  find(id: string, text: string, forward: boolean, next: boolean): void
  /** The search ended (the match found stays selected). */
  findStop(id: string): void
  /** The text selected on a tab's page ('' — none, or not one line of sense to search). */
  selectionText(id: string): Promise<string>
  /** A tab's page at a glance: its memory, its requests (none — asleep or gone). */
  tabStats(id: string): Promise<TabStats | undefined>
  /** What a tab's page no longer needs freed, the page left as it is (none — asleep or gone). */
  freeMemory(id: string): Promise<FreedMemory | undefined>
  /** A tab's page started anew in a process of its own, its history kept. */
  renewPage(id: string): Promise<void>
  go(id: string, url: string): void
  nav(id: string, action: NavAction): void
  zoom(id: string, percent: number): void
  /** The tab's page takes the keyboard (its tab clicked): its selection ready to copy again. */
  focusPage(id: string): void
  /** A tab's sound turned off / on (its sound icon clicked). */
  mute(id: string, on: boolean): void
  trust(id: string, host: string): void
  loginReply(reqId: string, user?: string, pass?: string): void
  bookmarks(): Bookmark[]
  setBookmarks(list: Bookmark[]): void
  suggest(q: string): Array<{ url: string; title: string; bookmark: boolean }>
  /** An address typed by hand in the address line and sent (the suggestions weigh it more). */
  typed(url: string): void
  clearHistory(): void
  /** Every page opening kept, newest first. */
  visits(): Visit[]
  /** Visits forgotten: these, or all from `from` to `to` (ms). */
  visitsDelete(ids: string[] | { from: number; to: number }): void
  settings(): BrowserSettings
  setSettings(patch: Partial<BrowserSettings>): BrowserSettings
  /** The built-in User-Agent (what '' means). */
  defaultUa(): string
  /** Chromium's switches the app started with (the settings' ones differ — a restart puts them on). */
  switchesAtStart(): string
  /** A tab as a device (undefined — as itself). */
  device(id: string, d?: DeviceMode): void
  /** The bookmark folders' popup window made ready (its page loaded) — the first folder opens at once. */
  folderMenuPrepare(): void
  /**
   * A bookmark folder's contents in its popup window (over the pages) by its chip (the chip's box in the window):
   * the pick, once it is closed (none — closed without one; the same folder's chip again — closed).
   */
  folderMenu(id: string, at: FolderAnchor): Promise<FolderMenuPick | undefined>
  choose(items: Array<{ id: string; label: string; checked?: boolean }>, x: number, y: number): Promise<string | undefined>
  /** The address line's right-click menu (native — over the pages): the clipboard's text when «Вставить и перейти» was picked. */
  addressMenu(field: FieldEditState): Promise<string | undefined>
  recState(): RecState
  rec(on: boolean, documents?: boolean): RecState
  recClear(): void
  recList(): RecItem[]
  recFull(ids: string[]): RecFull[]
  /** A downloaded file shown in its folder. */
  reveal(path: string): void
  /** Drops everything the site keeps (cache, cookies, storage) and reloads. */
  resetSite(id: string): Promise<void>
  passwords(): PasswordInfo[]
  pwAnswer(askId: string, answer: PwAnswer): void
  pwReveal(id: string): string
  /** A saved password put on the clipboard by main (the window need not have the focus; the password never comes to it). */
  pwCopy(id: string): void
  pwDelete(id: string): void
  pwFill(tabId: string, id: string): void
  /** Moving in: the other browsers' profiles found here; one's bookmarks taken; an exported passwords file taken. */
  importSources(): ImportSource[]
  importBookmarks(sourceId: string): { added: number; skipped: number }
  importPasswords(): Promise<{ added: number; updated: number; skipped: number } | undefined>
  neverList(): string[]
  neverRemove(origin: string): void
  certInfo(id: string): CertInfo | undefined
  ruler(id: string, on: boolean): void
  /** A tab's page as a picture: what is on the screen, or the whole of it (in pieces — the window puts them together). */
  pageShot(id: string, area: ShotArea): Promise<PageShot>
  /** A picture (PNG) saved where the person says (told as a download). */
  saveShot(png: Uint8Array, name: string): Promise<void>
  savePage(id: string): Promise<void>
  viewSource(id: string): void
  /** `url` — one of the page's several descriptions (`docs`). */
  swaggerFind(id: string, url?: string): Promise<{ url: string; text: string; docs?: Array<{ title: string; url: string }> } | { error: string; tried: string[] }>
  /** «Проверка»: on / off and its settings, the tabs it could not watch. */
  apiMapHosts(): ApiMapHost[]
  apiMapList(host?: string): ApiEndpoint[]
  /** The site's login as its requests carried it (token headers — the latest seen, kept in memory only; the session's cookies). */
  apiMapAuth(url: string): Promise<Array<[string, string]>>
  apiMapClear(host?: string): void
  checkState(): CheckState
  checkList(): CheckProblem[]
  checkSet(patch: Partial<CheckSettings>): CheckState
  /** These findings (none given — all) forgotten. */
  checkClear(ids?: string[]): void
  /** Such findings no more (or again). */
  checkMute(key: string, on?: boolean): void
  /** The findings that went into a bug note. */
  checkNote(ids: string[], note: string): void
  checkShow(tabId: string, sel: string): Promise<boolean>
  checkShot(tabId: string): Promise<Uint8Array | undefined>
  /** The inspector on / off on a tab. */
  inspect(id: string, on: boolean): void
  /** A tab's inspector as a whole (none — never turned on). */
  inspectView(id: string): InspectView | undefined
  /** Its log starts anew. */
  inspectClear(id: string): void
  /** A request of the log with its headers. */
  inspectRequest(id: string, reqId: string): InspectReq | undefined
  /** The site's passport made again. */
  inspectPassport(id: string): void
  /** The passport and the log as Markdown (for an AI, for a bug). */
  inspectReport(id: string): string
  /** An element of the log (its CSS path) shown on the page (`scroll` — brought into view); no path — the mark taken off. */
  inspectShow(id: string, selector?: string, scroll?: boolean): Promise<boolean>
}
export const BROWSER_METHODS: Array<keyof BrowserApi> = ['pwRecStart', 'pwRecStop', 'pwRecState', 'list', 'takeSession', 'saveSession', 'create', 'close', 'closedTabs', 'takeClosed', 'find', 'findStop', 'selectionText', 'tabStats', 'freeMemory', 'renewPage', 'go', 'nav', 'zoom', 'focusPage', 'mute', 'trust', 'loginReply', 'bookmarks', 'setBookmarks', 'suggest', 'typed', 'clearHistory', 'visits', 'visitsDelete', 'settings', 'setSettings', 'defaultUa', 'switchesAtStart', 'device', 'folderMenuPrepare', 'folderMenu', 'choose', 'addressMenu', 'recState', 'rec', 'recClear', 'recList', 'recFull', 'reveal', 'resetSite', 'passwords', 'pwAnswer', 'pwReveal', 'pwCopy', 'pwDelete', 'pwFill', 'importSources', 'importBookmarks', 'importPasswords', 'neverList', 'neverRemove', 'certInfo', 'ruler', 'swaggerFind', 'pageShot', 'saveShot', 'savePage', 'viewSource', 'apiMapHosts', 'apiMapList', 'apiMapAuth', 'apiMapClear', 'checkState', 'checkList', 'checkSet', 'checkClear', 'checkMute', 'checkNote', 'checkShow', 'checkShot', 'inspect', 'inspectView', 'inspectClear', 'inspectRequest', 'inspectPassport', 'inspectReport', 'inspectShow']
