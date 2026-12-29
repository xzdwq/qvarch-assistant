import { clipboard, shell, type WebContents } from 'electron'
import { existsSync } from 'node:fs'
import type { ApiEndpoint } from '../shared/apiMap'
import { cleanSession, type ApiMapHost, type Bookmark, type BrowserApi, type BrowserSession, type BrowserSettings, type BrowserTab, type CertInfo, type DeviceMode, type PasswordInfo, type PwAnswer, type PwRecState, type RecFull, type RecItem, type RecState, type Visit } from '../shared/browser'
import type { CheckProblem, CheckSettings, CheckState } from '../shared/check'
import { BrowserCore } from './browser/browserCore'
import { SWITCHES_MAX } from './browser/browserStore'
import { setPagesSandboxed, switchesAtStart } from './browser/processOptions'
import { findOnPage, stopFindOnPage } from './browser/findOnPage'
import { selectedText } from './browser/findMarks'
import type { TabStats } from '../shared/browser/tabStats'
import type { FreedMemory } from '../shared/browser/pageMemory'
import { PageMemory } from './browser/pageMemory'
import type { FieldEditState } from '../shared/browser/api'
import type { FolderAnchor, FolderMenuPick } from '../shared/browser/bookmarkMenu'
import type { FolderPopup } from './browser/folderPopup'
import type { ClosedPlace, ClosedTab } from '../shared/browser/closedTabs'
import { cleanSignInDomains } from '../shared/browser/signInDomains'
import { allowSignIn } from './browser/siteSignIn'
import { KEEPS_AWAKE, type Tab } from './browser/tab'
import { addressMenu, chooseMenu } from './browser/nativeMenus'
import { clearSiteData, readLocalStorage, saveShotAs } from './browser/pageTools'
import { PageShots } from './browser/pageShot'
import type { PageShot, ShotArea } from '../shared/browser/shot/shotPlan'
import { findSwagger, type SwaggerFound } from './browser/swaggerFind'
import { lookAtTab, takeLookReply } from './browser/pageLook'
import { pageLookText } from '../shared/browser/pageLook'
import { agentAsk } from './browser/agentSession'
import { sameAddress } from '../shared/browser/scenarioAddress'
import type { InspectReq, InspectView } from '../shared/browser/inspect/types'
import { newBookmarksOnly, type ImportSource } from '../shared/browser/browserImport'
import { importSources, pickPasswordsCsv, readImportBookmarks } from './browser/browserImport'

/**
 * The Браузер section's pages: each tab a WebContentsView of its own over the main window (the renderer reports
 * where each visible one goes — the rest are hidden), one persistent profile apart from the app. The tabs live in
 * BrowserCore, the rest in ./browser/ — the data on disk, the recordings, the extensions, «Проверка», the device
 * mode, passwords, certificates; this class answers the window's calls by name (BrowserApi), each from its part.
 */
export class Browser extends BrowserCore implements BrowserApi {
  // ---------- a page for an AI agent ----------
  /** The tab the agent's looks open pages in (one, taken again — never a tab per look). */
  private lookTab = ''
  /**
   * What a page offers to act on: the address given — a tab open at it, else the agent's own tab taken there (made
   * once, never brought to the front); looked at when its loads settled (a sign-in passes through redirects of its
   * own — the page they end at is the page); none — the tab shown (or looked at) last.
   */
  async look(url?: string): Promise<string> {
    if (url) {
      const at = [...this.tabs.values()].find((x) => !x.asleep && sameAddress(x.view.webContents.getURL() || x.t.url, url))
      const own = at ? undefined : this.tabs.get(this.lookTab)
      const t = at ?? own ?? this.tabs.get(this.create(url).id)!
      if (!at) this.lookTab = t.t.id
      if (own) this.go(own.t.id, url)
      return pageLookText(await lookAtTab(t, true), url)
    }
    const t = [...this.tabs.values()].filter((x) => !x.asleep && !/^about:blank$/.test(x.t.url)).sort((a, b) => Number(this.pages.isShown(b.t.id)) - Number(this.pages.isShown(a.t.id)) || b.seen - a.seen)[0]
    if (!t) throw new Error('Во встроенном браузере нет открытой страницы — дай адрес (url)')
    return pageLookText(await lookAtTab(t, t.t.loading))
  }
  /** A page's answer to a look. */
  lookReply(from: WebContents, id: unknown, look: unknown): void {
    takeLookReply(from, id, look)
  }
  /** A page's answer to an AI agent's command. */
  agentReply(from: WebContents, id: unknown, answer: unknown): void {
    agentAsk.reply(from, id, answer)
  }

  // ---------- a scenario run in the Браузер ----------
  /** Each note block's tab to run in (owner → tab id): kept for its next run. */
  private runTabs = new Map<string, string>()
  /**
   * The tab a block's scenario runs in, awake and made the shown one (a hidden page draws no frames — Playwright
   * waits for them before a click): a tab at the address the scenario starts at, if one is open; else the block's
   * own tab of its last run, taken there; else a new one at that address (a blank one — the scenario names none).
   */
  runTab(owner: string, url?: string): Tab {
    // (an extension's page in the background is not taken: a scenario would bring it to the strip)
    const at = url ? [...this.tabs.values()].find((x) => !x.t.hidden && sameAddress(x.asleep ? x.t.url : x.view.webContents.getURL() || x.t.url, url)) : undefined
    const own = at ? undefined : this.tabs.get(this.runTabs.get(owner) ?? '')
    const t = at ?? own ?? this.tabs.get(this.create(url ?? 'about:blank').id)!
    this.runTabs.set(owner, t.t.id)
    this.wake(t)
    if (own && url) this.go(t.t.id, url)
    // (a blank tab is made without loading anything — its page would have no frame to drive)
    else if (!url && !t.view.webContents.getURL()) void t.view.webContents.loadURL('about:blank').catch(() => undefined)
    this.emit('activate', { id: t.t.id })
    return t
  }
  /** A tab closed: no block runs in it any more (its next run takes another). */
  override close(id: string, place?: ClosedPlace): void {
    super.close(id, place)
    for (const [owner, tabId] of this.runTabs) if (tabId === id) this.runTabs.delete(owner)
  }
  closedTabs(): ClosedTab[] {
    return this.store.closedTabs()
  }
  takeClosed(id?: string): ClosedTab | undefined {
    return this.store.takeClosed(id)
  }

  // ---------- text searched on a page (Ctrl+F) ----------
  find(id: string, text: string, forward: boolean, next: boolean): void {
    const t = this.tabs.get(id)
    if (t && !t.asleep) findOnPage(t.view.webContents, text, forward, next)
  }
  findStop(id: string): void {
    const t = this.tabs.get(id)
    if (t && !t.asleep) stopFindOnPage(t.view.webContents)
  }
  async tabStats(id: string): Promise<TabStats | undefined> {
    const t = this.tabs.get(id)
    return t && !t.asleep && !t.view.webContents.isDestroyed() ? this.traffic.stats(t.view.webContents) : undefined
  }
  private memory = new PageMemory(this, this.traffic)
  async freeMemory(id: string): Promise<FreedMemory | undefined> {
    const t = this.tabs.get(id)
    return t && this.memory.free(t)
  }
  async renewPage(id: string): Promise<void> {
    const t = this.tabs.get(id)
    if (!t || t.asleep) return
    // (its page closed would lose that work)
    if (KEEPS_AWAKE.some((o) => t.dbg.has(o))) throw new Error('Во вкладке идёт запись, сценарий, работа ИИ или включён режим устройства')
    this.renew(t)
  }
  async selectionText(id: string): Promise<string> {
    const t = this.tabs.get(id)
    return t && !t.asleep ? selectedText(t.view.webContents) : ''
  }
  /** A tab's device mode told to its page again (a run's window size undone over it). */
  deviceAgain(t: Tab): void {
    void this.devices.apply(t)
  }
  /** A scenario is being recorded in this page (a tab's or a note's browser's). */
  recordingIn(wc: WebContents): boolean {
    return this.scenario.recordsIn(wc)
  }

  // ---------- a tab's page ----------
  /** A bad certificate accepted: this host opens (until the app quits). */
  trust(id: string, host: string): void {
    this.certs.trust(host)
    this.nav(id, 'reload')
  }
  /** Everything the site keeps (cache, cookies, storage, service workers) dropped, then a reload without the cache. */
  async resetSite(id: string): Promise<void> {
    const t = this.tabs.get(id)
    if (!t) return
    this.wake(t)
    let origin = ''
    try {
      origin = new URL(t.view.webContents.getURL() || t.t.url).origin
    } catch {
      return
    }
    if (!/^https?:/.test(origin)) return
    await clearSiteData(this.ses, origin)
    t.t.error = undefined
    t.view.webContents.reloadIgnoringCache()
  }
  /** The site's connection: plain http, or its certificate (who, by whom, until when, fingerprints). */
  certInfo(id: string): CertInfo | undefined {
    const t = this.tabs.get(id)
    return this.certs.info(t?.view.webContents.getURL() || t?.t.url || '')
  }
  /** The site's Swagger / OpenAPI description (what the page shows, else the usual places on its server). */
  async swaggerFind(id: string, url?: string): Promise<SwaggerFound> {
    const t = this.tabs.get(id)
    if (!t) return { error: 'Нет вкладки', tried: [] }
    this.wake(t)
    return findSwagger(t.view.webContents, (u, i) => this.ses.fetch(u, i), url)
  }
  /** A downloaded file shown in its folder. */
  reveal(path: string): void {
    if (existsSync(path)) shell.showItemInFolder(path)
  }
  /** What the sites keep in localStorage, as a Playwright run's storageState wants it. */
  localStorageOf(origins: string[]): ReturnType<typeof readLocalStorage> {
    return readLocalStorage(this.ses, this.tabs, origins)
  }
  /** The device mode (undefined — the tab as itself). */
  device(id: string, d?: DeviceMode): void {
    this.devices.set(id, d)
  }
  ruler(id: string, on: boolean): void {
    this.rulers.set(id, on)
  }
  private shots = new PageShots(this, this.rulers, this.devices)
  async pageShot(id: string, area: ShotArea): Promise<PageShot> {
    const t = this.tabs.get(id)
    if (!t || t.asleep) throw new Error('страница не открыта')
    return this.shots.take(t, area)
  }
  async saveShot(png: Uint8Array, name: string): Promise<void> {
    if (this.win) await saveShotAs(this.win, png, name, this.emit)
  }
  /** A tab's page takes the keyboard (its tab clicked): its selection is the page's again, ready to copy. */
  focusPage(id: string): void {
    this.pages.focus(id)
  }
  /** A tab's sound off / on: kept on the tab (an asleep page gets it when it wakes — wireTab). */
  mute(id: string, on: boolean): void {
    const t = this.tabs.get(id)
    if (!t) return
    t.t.muted = on || undefined
    if (!t.asleep && !t.view.webContents.isDestroyed()) t.view.webContents.setAudioMuted(on)
    this.changed()
  }

  // ---------- settings, bookmarks, the history ----------
  settings(): BrowserSettings {
    return { ...this.store.settings }
  }
  setSettings(patch: Partial<BrowserSettings>): BrowserSettings {
    const s = this.store.settings
    if (typeof patch.history === 'boolean') s.history = patch.history
    if (typeof patch.acceptBadCerts === 'boolean') s.acceptBadCerts = patch.acceptBadCerts
    if (typeof patch.signInDomains === 'string') {
      const before = s.signInDomains
      s.signInDomains = cleanSignInDomains(patch.signInDomains)
      allowSignIn(this.ses, s.signInDomains, before)
    }
    if (typeof patch.sleepMin === 'number' && patch.sleepMin >= 0) s.sleepMin = Math.min(240, Math.round(patch.sleepMin))
    // (pages opened from now on; the open ones — once restarted)
    if (typeof patch.pageSandbox === 'boolean') setPagesSandboxed((s.pageSandbox = patch.pageSandbox))
    // (put on at the next start)
    if (typeof patch.switches === 'string') s.switches = patch.switches.slice(0, SWITCHES_MAX)
    if (typeof patch.elementFrame === 'boolean' && patch.elementFrame !== s.elementFrame) {
      s.elementFrame = patch.elementFrame
      this.inspector.frameChanged()
    }
    if (typeof patch.ua === 'string') {
      s.ua = patch.ua.replace(/[\r\n]+/g, ' ').trim().slice(0, 1000)
      const ua = this.applyUserAgent()
      // the open tabs too (a device mode keeps its own)
      for (const t of this.tabs.values()) {
        if (t.asleep) continue
        t.view.webContents.setUserAgent(ua)
        if (t.t.device) void this.devices.apply(t)
        else void this.chromeLike(t)
      }
    }
    this.store.save()
    this.emit('settings', this.settings())
    return this.settings()
  }
  /** Chromium's switches the app started with (the settings' ones differ — a restart puts them on). */
  switchesAtStart(): string {
    return switchesAtStart()
  }
  /** The built-in User-Agent (what '' means). */
  defaultUa(): string {
    return this.uaDefault
  }
  // ---------- the open tabs between runs ----------
  /** 'kept' — the last run's tabs not taken yet (what the window says is not heard: it would replace them); 'open' —
   *  taken, the window's tabs kept as they change; 'closing' — the app quits (its tabs going one by one are not kept). */
  private sessionState: 'kept' | 'open' | 'closing' = 'kept'
  takeSession(): BrowserSession | undefined {
    if (this.sessionState !== 'kept') return undefined
    this.sessionState = 'open'
    return this.store.session()
  }
  saveSession(s: BrowserSession): void {
    if (this.sessionState === 'open') this.store.setSession(cleanSession(s))
  }
  closeAll(): void {
    this.sessionState = 'closing'
    super.closeAll()
  }
  bookmarks(): Bookmark[] {
    return this.store.bookmarks()
  }
  setBookmarks(list: Bookmark[]): void {
    this.store.setBookmarks(list)
  }
  suggest(q: string): Array<{ url: string; title: string; bookmark: boolean }> {
    return this.store.suggest(q)
  }
  typed(url: string): void {
    this.store.typed(url)
  }
  visits(): Visit[] {
    return this.store.visits()
  }
  visitsDelete(what: string[] | { from: number; to: number }): void {
    this.store.visitsDelete(what)
  }
  clearHistory(): void {
    this.store.clearHistory()
  }
  /** The bookmark folders' popup window (main/browser/folderPopup) — given by the app (it is a window of its own). */
  folderPopup?: FolderPopup
  folderMenuPrepare(): void {
    this.folderPopup?.prepare()
  }
  /** A bookmark folder's contents in its popup (over the pages) by its chip: the pick, once it is closed. */
  folderMenu(id: string, at: FolderAnchor): Promise<FolderMenuPick | undefined> {
    return this.folderPopup?.open(id, at) ?? Promise.resolve(undefined)
  }
  /** A native menu (over the pages): '-' — a line, '#…' — a heading, `checked` — the current one. */
  choose(items: Array<{ id: string; label: string; checked?: boolean }>, x: number, y: number): Promise<string | undefined> {
    return chooseMenu(items, x, y, this.win)
  }
  addressMenu(field: FieldEditState): Promise<string | undefined> {
    return addressMenu(field, this.win)
  }

  // ---------- the recordings: the requests, a Playwright scenario ----------
  recState(): RecState {
    return this.recorder.state()
  }
  rec(on: boolean, documents?: boolean): RecState {
    return this.recorder.set(on, documents)
  }
  recClear(): void {
    this.recorder.clear()
  }
  recList(): RecItem[] {
    return this.recorder.list()
  }
  recFull(ids: string[]): RecFull[] {
    return this.recorder.full(ids)
  }
  /** Files picked while recording a scenario → kept with the notebook (index.ts sets it). */
  set onRecordFiles(f: ((paths: string[]) => string[]) | undefined) {
    this.scenario.onRecordFiles = f
  }
  get onRecordFiles(): ((paths: string[]) => string[]) | undefined {
    return this.scenario.onRecordFiles
  }
  pwRecState(): PwRecState | undefined {
    return this.scenario.state()
  }
  pwRecStart(note: string, key: string, url: string, screen?: { w: number; h: number }): BrowserTab {
    return this.scenario.start(note, key, url, screen)
  }
  pwRecStop(cancel = false): Promise<{ note: string; key: string; url: string; lines: string[] } | undefined> {
    return this.scenario.stop(cancel)
  }

  // ---------- passwords ----------
  passwords(): PasswordInfo[] {
    return this.passwordVault.passwords()
  }
  pwAnswer(askId: string, answer: PwAnswer): void {
    this.passwordVault.answer(askId, answer)
  }
  pwReveal(id: string): string {
    return this.passwordVault.reveal(id)
  }
  pwCopy(id: string): void {
    clipboard.writeText(this.passwordVault.reveal(id))
  }
  pwDelete(id: string): void {
    this.passwordVault.remove(id)
  }
  pwFill(tabId: string, id: string): void {
    this.passwordVault.fill(tabId, id)
  }
  neverList(): string[] {
    return this.passwordVault.neverList()
  }
  neverRemove(origin: string): void {
    this.passwordVault.neverRemove(origin)
  }

  // ---------- moving in from another browser ----------
  importSources(): ImportSource[] {
    return importSources()
  }
  /** A profile's bookmarks added as a folder at the bar's end (the ones here already left out). */
  importBookmarks(sourceId: string): { added: number; skipped: number } {
    const f = readImportBookmarks(sourceId)
    if (!f) return { added: 0, skipped: 0 }
    const { folder, added, skipped } = newBookmarksOnly(f, this.store.bookmarks())
    if (folder) this.store.setBookmarks([...this.store.bookmarks(), folder])
    return { added, skipped }
  }
  /** A browser's exported passwords file picked and taken in (none picked — undefined). */
  async importPasswords(): Promise<{ added: number; updated: number; skipped: number } | undefined> {
    const r = await pickPasswordsCsv(this.window())
    if (!r) return undefined
    return { ...this.passwordVault.importLogins(r.logins), skipped: r.skipped }
  }

  // ---------- «Проверка», «Карта API» ----------
  checkState(): CheckState {
    return this.checkTabs.state()
  }
  checkList(): CheckProblem[] {
    return this.checkTabs.problems()
  }
  checkSet(patch: Partial<CheckSettings>): CheckState {
    return this.checkTabs.set(patch)
  }
  checkClear(ids?: string[]): void {
    this.checkTabs.check.clear(Array.isArray(ids) ? ids.map(String) : undefined)
  }
  checkMute(key: string, on = true): void {
    this.checkTabs.check.mute(String(key), on !== false)
  }
  checkNote(ids: string[], note: string): void {
    this.checkTabs.check.setNote(ids.map(String), String(note))
  }
  checkShow(tabId: string, sel: string): Promise<boolean> {
    return this.checkTabs.show(tabId, sel)
  }
  checkShot(tabId: string): Promise<Uint8Array | undefined> {
    return this.checkTabs.shot(tabId)
  }
  apiMapHosts(): ApiMapHost[] {
    return this.checkTabs.apiMap.hosts()
  }
  apiMapList(host?: string): ApiEndpoint[] {
    return this.checkTabs.apiMapList(host)
  }
  apiMapAuth(url: string): Promise<Array<[string, string]>> {
    return this.checkTabs.apiMapAuth(url)
  }
  apiMapClear(host?: string): void {
    this.checkTabs.apiMap.clear(host)
  }

  // ---------- the inspector ----------
  inspect(id: string, on: boolean): void {
    this.inspector.set(String(id), on === true)
  }
  inspectView(id: string): InspectView | undefined {
    return this.inspector.view(String(id))
  }
  inspectClear(id: string): void {
    this.inspector.clear(String(id))
  }
  inspectRequest(id: string, reqId: string): InspectReq | undefined {
    return this.inspector.request(String(id), String(reqId))
  }
  inspectPassport(id: string): void {
    this.inspector.refreshPassport(String(id))
  }
  inspectReport(id: string): string {
    return this.inspector.report(String(id))
  }
  inspectShow(id: string, selector?: string, scroll?: boolean): Promise<boolean> {
    return this.inspector.show(String(id), typeof selector === 'string' && selector ? selector : undefined, scroll === true)
  }
  /**
   * The inspector's report for an AI: the tab at the address (none — the one shown); its inspector turned on if it
   * was not, and its passport waited for a while.
   */
  async inspectFor(url?: string): Promise<string> {
    const shown = [...this.tabs.values()].filter((x) => !x.asleep && /^https?:/.test(x.t.url)).sort((a, b) => Number(this.pages.isShown(b.t.id)) - Number(this.pages.isShown(a.t.id)) || b.seen - a.seen)
    const t = url ? shown.find((x) => sameAddress(x.view.webContents.getURL() || x.t.url, url)) : shown[0]
    if (!t) throw new Error(url ? `Вкладка с адресом ${url} не открыта во встроенном браузере` : 'Во встроенном браузере нет открытой страницы')
    if (!this.inspector.isOn(t.t.id)) this.inspector.set(t.t.id, true)
    for (let i = 0; i < 40 && this.inspector.view(t.t.id)?.passport?.pending !== false; i++) await new Promise((r) => setTimeout(r, 300))
    return this.inspector.report(t.t.id)
  }
}
