import { TabTraffic } from './tabTraffic'
import { app, WebContentsView, type BrowserWindow, type Session, type WebContents } from 'electron'
import { release } from 'node:os'
import { mayFallAsleep } from '../../shared/browser/tabSleep'
import { KeptTabs } from './keptTabs'
import { chromeMetadata, identityHeaders, windowsPlatformVersion, type UaMetadata, type UaSystem } from '../../shared/browser/chromeIdentity'
import { tellIdentity } from './pageIdentity'
import { browserId, type BrowserEmit, type BrowserTab, type ClosedPlace, type NavAction } from '../../shared/browser'
import { Extensions } from '../extensions/extensions'
import { browserSession, guardPermissions, keepDownloads } from './profileSession'
import { SOURCE_SCHEME, sourcePage } from '../viewSource'
import { BrowserStore } from './browserStore'
import { pagesSandboxed, setPagesSandboxed } from './processOptions'
import { CheckTabs } from './checkTabs'
import { DeviceEmulation } from './deviceEmulation'
import { DockedDevTools } from './dockedDevTools'
import { HookSearch } from './hookSearch'
import { InspectMode } from './inspect/inspectMode'
import { TechDetector } from './inspect/techDetector'
import { LinkStatus } from './linkStatus'
import { PageLayout } from './pageLayout'
import { PageZoom } from './pageZoom'
import { clearSiteCaches, wirePageLife } from './pageLife'
import { mayOpenExternal } from './externalApps'
import { PageRulers, savePageAs } from './pageTools'
import { PasswordVault } from './passwordVault'
import { RequestRecorder } from './requestRecorder'
import { ScenarioRecorder } from './scenarioRecorder'
import { SiteCertificates } from './siteCertificates'
import { allowSignIn, askSignInOutsideTabs } from './siteSignIn'
import { KEEPS_AWAKE, restOf, type Rect, type Tab } from './tab'
import { windowLook, type WindowLook } from '../../shared/theme'
import { urlHost } from '../../shared/url'
import { TabCdp } from './tabCdp'
import { wireTab, type TabEventsHost } from './tabEvents'

/** The built files the browser runs (paths from the app's build folder — ctx.mainDir). */
export interface BrowserFiles {
  /** Its pages' preload (sign-in forms, rulers, a scenario's recorder). */
  preload: string
  /** The extensions' search process (in the sites' answers). */
  hookWorker: string
  /** An extension's background process. */
  extWorker: string
  /** The inspector's technologies process. */
  inspectWorker: string
}

/**
 * The browser's core: the tabs (each a WebContentsView of its own over the main window), one persistent profile apart
 * from the app, and its parts made and wired — what they share (BrowserHost) and the tabs' life: made, asleep and
 * woken, navigated, closed. The window's calls by name are answered by Browser (../browser.ts) on top of it.
 */
export class BrowserCore implements TabEventsHost {
  readonly tabs = new Map<string, Tab>()
  readonly ses: Session
  readonly cdp: TabCdp
  readonly store: BrowserStore
  readonly extensions: Extensions
  readonly kept: KeptTabs
  readonly hookSearch: HookSearch
  readonly checkTabs: CheckTabs
  readonly scenario: ScenarioRecorder
  readonly devTools: DockedDevTools
  readonly pageZoom: PageZoom
  readonly linkStatus: LinkStatus
  readonly inspector: InspectMode
  protected win: BrowserWindow | undefined
  private appLook: WindowLook = windowLook(undefined, true)
  protected uaDefault = ''
  protected pages: PageLayout
  protected recorder: RequestRecorder
  protected devices: DeviceEmulation
  readonly passwordVault: PasswordVault
  readonly rulers: PageRulers
  protected certs = new SiteCertificates()
  /** The sign-in questions asked (one shown at a time): their tab and Chromium's callback. */
  private logins = new Map<string, { tabId: string; cb: (u?: string, p?: string) => void }>()

  constructor(
    root: string,
    readonly files: BrowserFiles,
    private emitEvent: BrowserEmit,
  ) {
    this.ses = browserSession()
    this.store = new BrowserStore(root, () => this.tabs.values(), this.emit)
    setPagesSandboxed(this.store.settings.pageSandbox)
    this.cdp = new TabCdp((tab) => {
      tab.rec = false
      tab.dbg.clear()
      tab.devScale = undefined
      if (tab.t.device) {
        tab.t.device = undefined
        this.changed()
      }
    })
    // (the parts that listen to the pages' protocol, in the order they hear it)
    this.recorder = new RequestRecorder(this)
    // (an extension changed, the search paused: the pages' search follows)
    this.extensions = new Extensions(
      root,
      { searchWorker: files.hookWorker, extWorker: files.extWorker },
      { tabs: this.tabs, byContents: (wc) => this.byContents(wc), open: (url) => this.open(url), emit: this.emit, searchChanged: () => this.hookSearch.syncAll(), tabHidden: (id) => this.kept.isHidden(id), keptChanged: () => this.kept.sync(), showKept: (extId) => this.kept.show(extId) },
    )
    // the sites the extensions keep open in the background (their pages made once the browser is whole)
    this.kept = new KeptTabs({
      tabs: this.tabs,
      create: (url, opener, keptBy) => this.create(url, opener, keptBy),
      go: (id, url) => this.go(id, url),
      wake: (t) => this.wake(t),
      remove: (id) => this.remove(id),
      unshow: (id) => this.unshow(id),
      changed: () => this.changed(),
      emit: this.emit,
      extensions: () => this.extensions.list(),
      buttonsChanged: () => this.extensions.buttons.changed(),
    })
    setImmediate(() => this.kept.sync())
    this.hookSearch = new HookSearch(this, this.extensions.search)
    this.checkTabs = new CheckTabs(root, this)
    this.devices = new DeviceEmulation(this)
    this.scenario = new ScenarioRecorder(this, (id, d) => this.devices.set(id, d))
    this.passwordVault = new PasswordVault(root, this)
    this.rulers = new PageRulers(this)
    this.devTools = new DockedDevTools(this, { level: () => this.store.devtoolsZoom(), set: (z) => this.store.setDevtoolsZoom(z) }, () => this.appLook)
    this.pageZoom = new PageZoom(this, this.store)
    this.pages = new PageLayout(this, (t) => void this.devices.apply(t, true))
    this.linkStatus = new LinkStatus({ window: () => this.win, pageBox: (id) => this.pages.boxOf(id) })
    this.inspector = new InspectMode(this, new TechDetector(files.inspectWorker), (tab, x, y) => (this.devTools.open(tab), tab.view.webContents.inspectElement(x, y)), () => this.store.settings.elementFrame)
    this.setupSession()
    // the tabs not looked at for a while fall asleep (each page is a process of its own: memory)
    setInterval(() => this.sleepIdle(), 60_000)
  }
  /**
   * The browser's User-Agent put everywhere a page's parts read it: the profile's session (its pages, its requests)
   * and the process's own (`app.userAgentFallback` — a site's shared and service workers take theirs from it). One
   * string in all of them: a check (Cloudflare's) that meets two in one page takes it for a fake and fails.
   */
  protected applyUserAgent(): string {
    const ua = this.userAgent()
    this.ses.setUserAgent(ua)
    app.userAgentFallback = ua
    return ua
  }
  /** The profile's session: a browser's User-Agent, certificates, the source viewer, permissions, downloads. */
  private setupSession(): void {
    // a browser's User-Agent (not "Electron" / the app — some sites refuse those)
    this.uaDefault = this.ses.getUserAgent().replace(/\s+Electron\/\S+/i, '').replace(/\s+qvarch[-\w]*\/\S+/i, '')
    this.applyUserAgent()
    // every request as Chrome's: its Client Hints say Chrome too (each page is also told so — chromeLike; this covers
    // what the protocol does not reach: workers, a page's very first request, the notes' browsers)
    // (the session's stages are the extensions' gate: the browser's own work at a stage goes first there)
    this.extensions.traffic.wire(this.ses, (d) => {
      // (a tab's network at a glance: counted here, nothing attached to the page)
      this.traffic.note(d)
      const o = this.uaOverride()
      return identityHeaders(d.requestHeaders, d.url, o.userAgent, o.userAgentMetadata)
    })
    // each site's certificate as Chromium checked it — kept to show it (the check itself stays Chromium's: -3)
    this.ses.setCertificateVerifyProc((req, cb) => {
      this.certs.remember(req)
      cb(-3)
    })
    // «Просмотр кода страницы»: our own viewer (qa-source:<address>), fetched with the site's cookies
    this.ses.protocol.handle(SOURCE_SCHEME, (req) => sourcePage(req.url.slice(SOURCE_SCHEME.length + 1), (u) => this.ses.fetch(u), this.appLook.scheme))
    // the Windows sign-in: by itself — to the listed domains only; any other site asks the person
    allowSignIn(this.ses, this.store.settings.signInDomains)
    askSignInOutsideTabs(this.ses, (wc) => !!this.byContents(wc), () => this.appLook)
    guardPermissions(this.ses, () => this.store.settings.sitePermissions, (page, url) => mayOpenExternal(this, page, url))
    keepDownloads(this.ses, this.emit)
    app.on('certificate-error', (e, wc, url, error, _cert, cb, isMainFrame) => {
      // (the browser's profile only: its tabs, their popups, the notes' browsers — the app's own windows are not its business)
      if (wc.session !== this.ses) return
      const host = urlHost(url)
      e.preventDefault()
      if (this.certs.isTrusted(host)) return cb(true)
      // the setting: internal sites with their own / expired certificates open (the lock shows it red)
      if (this.store.settings.acceptBadCerts) {
        this.certs.trust(host)
        return cb(true)
      }
      cb(false)
      // a part of the page (a counter, an ad, a picture) is simply not loaded — the page stays
      const tab = isMainFrame ? this.byContents(wc) : undefined
      if (!tab) return
      tab.t.error = { code: -200, desc: error, url, cert: true, host }
      this.changed()
    })
  }

  // ---------- what the parts share ----------
  /** The browser's news to the window (bound: the parts take it as a function). */
  readonly emit: BrowserEmit = (type, payload) => this.emitEvent(type, payload)
  /** Each page's requests counted (the status line's word about the tab shown). */
  readonly traffic = new TabTraffic()
  window(): BrowserWindow | undefined {
    return this.win
  }
  changed(): void {
    this.emit('tabs', this.list())
  }
  byContents(wc: WebContents): Tab | undefined {
    for (const t of this.tabs.values()) if (!t.asleep && t.view.webContents === wc) return t
    return undefined
  }
  userAgent(): string {
    return this.store.settings.ua || this.uaDefault
  }
  /** This computer as Chrome reports it (its Windows' version, its processor). */
  private readonly uaSystem: UaSystem = { platformVersion: windowsPlatformVersion(release()), architecture: process.arch.startsWith('arm') ? 'arm' : 'x86', bitness: process.arch.endsWith('64') ? '64' : '32' }
  uaOverride(ua = this.userAgent(), mobile = false): { userAgent: string; userAgentMetadata?: UaMetadata } {
    const meta = chromeMetadata(ua, this.uaSystem, mobile)
    return { userAgent: ua, ...(meta ? { userAgentMetadata: meta } : {}) }
  }
  /**
   * A tab's page told it is Chrome — its Client Hints and navigator.userAgentData, as Chrome's (a device mode — its
   * own). Its DevTools holding the page — the User-Agent alone (the session's headers still say Chrome).
   */
  async chromeLike(t: Tab, url = t.view.webContents.getURL()): Promise<void> {
    if (t.t.device || t.asleep) return
    try {
      await tellIdentity(t.view.webContents, this.cdp.use(t, 'chrome'), url, () => this.uaOverride())
    } catch {
      // (the page's DevTools hold it, the page going, no document yet — told at its navigation's start)
    }
  }
  /**
   * A tab kept telling its pages what browser they are in (Chrome; a sign-in host — Firefox): at every main-frame
   * navigation's start (told before a page has a document, Chromium drops it — the first blank page gives way).
   */
  private keepChromeLike(t: Tab): void {
    t.view.webContents.on('did-start-navigation', (d) => d.isMainFrame && !d.isSameDocument && void this.chromeLike(t, d.url))
  }
  askLogin(tab: Tab, info: { host: string; realm: string }, cb: (user?: string, pass?: string) => void): void {
    // the window shows the newest question only: the ones before are cancelled (else their requests hang for ever)
    this.cancelLogins()
    const reqId = browserId()
    this.logins.set(reqId, { tabId: tab.t.id, cb })
    this.emit('login', { reqId, tabId: tab.t.id, host: info.host, realm: info.realm })
  }
  loginReply(reqId: string, user?: string, pass?: string): void {
    const ask = this.logins.get(reqId)
    this.logins.delete(reqId)
    ask?.cb(user, pass)
  }
  /** The sign-in questions not answered (of a tab — closed, its page made anew; none — all) cancelled. */
  protected cancelLogins(tabId?: string): void {
    for (const [id, a] of [...this.logins])
      if (tabId === undefined || a.tabId === tabId) {
        this.logins.delete(id)
        a.cb()
      }
  }

  // ---------- the window ----------
  /** The app's look now (its theme changed): what the browser draws itself — an empty page's ground, the source viewer, the sign-in window, the pages' tools. */
  setLook(look: WindowLook): void {
    this.appLook = look
    this.devTools.applyLook()
  }
  /** The main window (made again after it was closed for good): every page goes into it. */
  attach(win: BrowserWindow): void {
    if (this.win === win) return
    this.win = win
    this.pages.attach(win)
  }
  layout(rects: Rect[]): void {
    this.pages.layout(rects)
    this.linkStatus.follow()
  }

  // ---------- tabs ----------
  /** The tabs of the strip (an extension's page in the background is not one). */
  list(): BrowserTab[] {
    return [...this.tabs.values()].filter((t) => !t.t.hidden).map((t) => t.t)
  }
  /** A page off the screen now (the renderer no longer lays it out: hidden, not closed). */
  private unshow(id: string): void {
    this.pages.forget(id)
    const t = this.tabs.get(id)
    if (t && !t.asleep) t.view.setVisible(false)
  }
  private makeView(): WebContentsView {
    // the preload only sees sign-in forms (to offer saving / filling a password) — the page cannot reach it
    const view = new WebContentsView({ webPreferences: { session: this.ses, sandbox: pagesSandboxed(), contextIsolation: true, nodeIntegration: false, spellcheck: false, preload: this.files.preload } })
    // (the window's own canvas while a page has nothing to draw yet; its document there — white under it, as browsers
    // give a page that sets no background of its own)
    view.setBackgroundColor(this.appLook.bg)
    const wc = view.webContents
    wc.on('did-start-navigation', (d) => d.isMainFrame && !d.isSameDocument && !wc.isDestroyed() && view.setBackgroundColor(this.appLook.bg))
    wc.on('dom-ready', () => !wc.isDestroyed() && view.setBackgroundColor('#ffffff'))
    view.setVisible(false)
    return view
  }
  /** Tabs not shown for the set minutes fall asleep — not one recording, running a scenario, with the tools open, as a device, loading or playing sound. */
  private sleepIdle(): void {
    const min = this.store.settings.sleepMin
    if (!min || this.recorder.recording) return
    const now = Date.now()
    let slept = false
    for (const [id, t] of this.tabs) {
      if (t.asleep || t.t.keptBy || this.pages.isShown(id) || !mayFallAsleep(restOf(t), now, min) || t.dev || t.t.device || t.t.loading || t.rec || KEEPS_AWAKE.some((o) => t.dbg.has(o))) continue
      try {
        if (t.view.webContents.isCurrentlyAudible() || /^about:blank$/.test(t.t.url)) continue
        // (asleep first: its page closing is ours, not the page's own)
        this.fellAsleep(id, t)
        this.win?.contentView.removeChildView(t.view)
        t.view.webContents.close()
      } catch {
        // gone already
        this.fellAsleep(id, t)
      }
      slept = true
    }
    // (the tabs' list told only when one went to sleep)
    if (slept) this.changed()
  }
  /** A tab whose page is no more: made again when it is shown. */
  private fellAsleep(id: string, t: Tab): void {
    t.asleep = true
    t.t.asleep = true
    // (its page's extension buttons go with its page)
    this.extensions.buttons.dropTab(id)
    t.t.loading = false
  }
  /**
   * A tab's page closed itself (window.close() — a sign-in done): the tab goes with it, as in any browser. A page an
   * extension keeps — back to the background, asleep: made again when it is needed.
   */
  closedItself(t: Tab): void {
    const id = t.t.id
    this.devTools.close(t)
    this.fellAsleep(id, t)
    try {
      this.win?.contentView.removeChildView(t.view)
    } catch {
      // the window is gone
    }
    this.close(id)
  }
  /** A tab asleep made again: its page loads at the address it had (zoomed as its site — when it is there), or with the `history` given back. */
  wake(t: Tab, history?: Electron.RestoreOptions): void {
    if (!t.asleep) return
    t.view = this.makeView()
    // (an extension's page in the background never slowed down — its new view too)
    if (t.t.keptBy) t.view.webContents.setBackgroundThrottling(false)
    t.asleep = false
    t.t.asleep = false
    // (woken for some work, not shown: it does not sleep again at once)
    t.usedAt = Date.now()
    // (what the page before it played is over)
    t.playing = false
    t.t.audible = undefined
    // (a page whose process was gone or hung — a process of its own now)
    if (t.t.error?.gone) t.t.error = undefined
    t.dbg = new Set()
    t.rec = false
    this.win?.contentView.addChildView(t.view)
    wireTab(this, t)
    wirePageLife(this, t)
    this.keepChromeLike(t)
    if (this.recorder.recording) void this.recorder.attach(t)
    t.checkScript = undefined
    t.checkCtx = undefined
    void this.checkTabs.sync(t)
    void this.inspector.sync(t, true)
    t.t.zoom = this.store.siteZoom(t.t.url)
    const ua = this.store.settings.ua
    if (ua) t.view.webContents.setUserAgent(ua)
    const wc = t.view.webContents
    void (history ? wc.navigationHistory.restore(history) : wc.loadURL(t.t.url)).catch(() => undefined)
    this.changed()
  }
  /**
   * A tab's page started again at its address — its process crashed or does not answer («Перезапустить»): the view
   * closed (its process not answering keeps no one waiting), the site's caches cleared (a broken cached script or
   * compiled code, a service worker would crash it again on every start; its cookies and storage stay — the person
   * stays signed in), and made anew, as a tab waking up.
   */
  private async restartPage(t: Tab): Promise<void> {
    if (!t.asleep) this.closePage(t)
    t.t.error = undefined
    // (loading while the caches go: not put to sleep; opened meanwhile — it wakes as usual, this wake then does nothing)
    t.t.loading = true
    this.changed()
    await clearSiteCaches(this.ses, t.t.url)
    if (!this.tabs.has(t.t.id)) return
    this.wake(t)
    this.pages.relayout()
  }
  /** A tab's page (its process with it) closed, the tab staying: made again by `wake`. */
  private closePage(t: Tab): void {
    this.devTools.close(t)
    this.cancelLogins(t.t.id)
    // (asleep first: its page closing is ours, not the page's own)
    t.asleep = true
    try {
      this.win?.contentView.removeChildView(t.view)
      t.view.webContents.close()
    } catch {
      // gone already
    }
    this.pages.forget(t.t.id)
  }
  /** A heavy page given a new process: the same address, the tab's history kept (the site's caches too). */
  protected renew(t: Tab): void {
    const h = t.view.webContents.navigationHistory
    const history = { entries: h.getAllEntries(), index: h.getActiveIndex() }
    this.closePage(t)
    this.wake(t, history.entries.length ? history : undefined)
    t.t.loading = true
    this.pages.relayout()
  }
  /** A tab opened by the app itself (a recording, a link, a trace): made the shown one of its pane. */
  open(url: string): BrowserTab {
    const t = this.create(url)
    this.emit('activate', { id: t.id })
    return t
  }
  /** A tab made; `keptBy` — an extension's page in the background (not on the strip, never slowed down). */
  create(url = 'about:blank', opener?: string, keptBy?: string): BrowserTab {
    // the site already playing in the background: that very page shown (no second copy, no second set of buttons)
    const waiting = keptBy || opener ? undefined : this.kept.showFor(url)
    if (waiting) return waiting
    const id = browserId()
    const view = this.makeView()
    const kept = typeof keptBy === 'string' && keptBy ? { keptBy, hidden: true } : {}
    const tab: Tab = { t: { id, url, title: url === 'about:blank' ? 'Новая вкладка' : url, loading: false, canBack: false, canFwd: false, zoom: this.store.siteZoom(url), ...kept }, view, rec: false, ruler: { on: false, v: [], h: [] }, dbg: new Set(), seen: Date.now() }
    if (tab.t.keptBy) view.webContents.setBackgroundThrottling(false)
    this.tabs.set(id, tab)
    this.win?.contentView.addChildView(view)
    wireTab(this, tab)
    wirePageLife(this, tab)
    this.keepChromeLike(tab)
    if (this.recorder.recording) void this.recorder.attach(tab)
    this.hookSearch.sync(tab, url)
    void this.checkTabs.sync(tab)
    if (url !== 'about:blank') void view.webContents.loadURL(url).catch(() => undefined)
    this.changed()
    if (opener) this.emit('opened', { id, opener })
    return tab.t
  }
  /** A tab closed (an extension's page shown as a tab — back to the background); `place` — the person closed it there. */
  close(id: string, place?: ClosedPlace): void {
    const t = this.tabs.get(id)
    if (!t || this.kept.hides(t)) return
    this.remove(id, place)
  }
  /** A tab closed for good; `place` — kept in «Недавно закрытые» (a blank page is not). */
  remove(id: string, place?: ClosedPlace): void {
    const t = this.tabs.get(id)
    if (!t) return
    if (place && t.t.url !== 'about:blank') this.store.addClosed({ id: browserId(), url: t.t.url, title: t.t.title, at: Date.now(), ...place, ...(t.t.favicon ? { favicon: t.t.favicon } : {}) })
    // the recording tab closed: the recording stays (stopped from the bar) — its lines are kept
    this.tabs.delete(id)
    this.pages.forget(id)
    this.checkTabs.forget(id)
    this.cancelLogins(id)
    this.devTools.close(t)
    this.linkStatus.forget(id)
    this.inspector.forget(id)
    this.extensions.buttons.dropTab(id)
    try {
      if (!t.asleep) {
        this.win?.contentView.removeChildView(t.view)
        t.view.webContents.close()
      }
    } catch {
      // already gone
    }
    this.changed()
  }
  go(id: string, url0: string): void {
    const t = this.tabs.get(id)
    if (!t) return
    this.wake(t)
    // view-source: typed — our source viewer
    const url = url0.replace(/^view-source:/i, `${SOURCE_SCHEME}:`)
    // (its process gone or not answering: made anew — at the address typed)
    const gone = !!t.t.error?.gone
    t.t.error = undefined
    // (the address is the new page's from now on — the icon shown is the old one's: none known yet)
    t.icon?.leave(url, true)
    t.t.url = url
    // an address typed in the recording tab: a line of its own
    this.scenario.onAddressTyped(id, url)
    if (gone) void this.restartPage(t)
    else void t.view.webContents.loadURL(url).catch(() => undefined)
    this.changed()
  }
  nav(id: string, action: NavAction): void {
    const t = this.tabs.get(id)
    if (!t) return
    this.wake(t)
    // (its process gone or not answering: a reload is its start anew)
    if ((action === 'reload' || action === 'hard') && t.t.error?.gone) return void this.restartPage(t)
    const wc = t.view.webContents
    const h = wc.navigationHistory
    const NAV: Record<NavAction, () => void> = {
      back: () => h.canGoBack() && h.goBack(),
      fwd: () => h.canGoForward() && h.goForward(),
      reload: () => ((t.t.error = undefined), wc.reload()),
      hard: () => ((t.t.error = undefined), wc.reloadIgnoringCache()),
      stop: () => wc.stop(),
      devtools: () => this.devTools.toggle(t),
    }
    NAV[action]?.()
  }
  /** A tab's zoom: its site's (every tab there goes with it), remembered between runs. */
  zoom(id: string, percent: number): void {
    const t = this.tabs.get(id)
    if (!t) return
    this.wake(t)
    this.pageZoom.set(t, percent)
  }
  /** «Сохранить как…»: the page with its files (or one .mhtml), where the user says. */
  async savePage(id: string): Promise<void> {
    const t = this.tabs.get(id)
    if (!t || !this.win) return
    this.wake(t)
    await savePageAs(this.win, t.view.webContents, this.emit)
  }
  /** «Просмотр кода страницы»: its source in a tab of its own. */
  viewSource(id: string): void {
    const url = this.tabs.get(id)?.view.webContents.getURL()
    if (url && /^(https?|file):/.test(url)) this.create(`${SOURCE_SCHEME}:${url}`, id)
  }
  closeAll(): void {
    for (const id of [...this.tabs.keys()]) this.remove(id)
    // what waits to be written goes now (the app quits)
    this.store.flush()
  }
}
