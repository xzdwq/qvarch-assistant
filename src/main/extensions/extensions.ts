import type { WebContents } from 'electron'
import type { BrowserEmit } from '../../shared/browser'
import type { HookHit, HookStatus } from '../../shared/hooks'
import type { BackgroundState, ExtensionsApi } from '../../shared/extensions/api'
import type { ExtControl } from '../../shared/extensions/controls'
import { isControlPlace, type BrowserExtension, type ControlPlace } from '../../shared/extensions/model'
import type { ExtLogLine, ExtTabInfo, FromWorker } from '../../shared/extensions/workerProtocol'
import type { Tab } from '../browser/tab'
import { AppActions, BackgroundGone } from './appActions'
import type { AppHost } from './appHost'
import { BackgroundHost } from './backgroundHost'
import { ExtensionControls } from './extensionControls'
import { ExtensionStore } from './extensionStore'
import { PageLink } from './pageLink'
import { ResponseSearch } from './responseSearch'
import { TrafficGate } from './trafficGate'

/** What of the browser the extensions use. */
export interface ExtensionsBrowser {
  readonly tabs: Map<string, Tab>
  byContents(wc: WebContents): Tab | undefined
  open(url: string): unknown
  readonly emit: BrowserEmit
  /** The extensions' list changed or the search paused: the pages' search follows. */
  searchChanged(): void
  /** Whether a tab is a page in the background now (its tab buttons stand on the bar). */
  tabHidden(tabId: string): boolean
  /** The extensions' list changed: the sites they keep open follow. */
  keptChanged(): void
  /** An extension's site kept in the background shown as a tab. */
  showKept(extId: string): void
}
/** The built processes the extensions run. */
export interface ExtensionFiles {
  searchWorker: string
  extWorker: string
}
/** Lines kept of one extension's console. */
const LOG_MAX = 300
/** Lines one extension may write in a second (more — left out, said once). */
const LOG_RATE = 100

/** The background's messages main acts on (the ones its host does not answer itself), each by its part. */
type WorkerTable = { [K in FromWorker['type']]?: (extId: string, m: Extract<FromWorker, { type: K }>) => void }

/**
 * The Браузер's extensions: kept on disk, on their sites' pages (PageLink), their backgrounds (BackgroundHost), the
 * traffic through them (TrafficGate), their buttons (ExtensionControls), the search in the answers (ResponseSearch),
 * their consoles; the window's calls by name (ExtensionsApi).
 */
export class Extensions implements ExtensionsApi {
  readonly store: ExtensionStore
  readonly search: ResponseSearch
  readonly traffic: TrafficGate
  readonly buttons: ExtensionControls
  readonly pages: PageLink
  private readonly host: BackgroundHost
  /** `ext.app` (none — the app's services are not there yet). */
  private app?: AppActions
  private readonly logs = new Map<string, ExtLogLine[]>()
  private readonly rate = new Map<string, { sec: number; n: number }>()
  private statesTimer?: NodeJS.Timeout

  constructor(
    root: string,
    files: ExtensionFiles,
    private readonly b: ExtensionsBrowser,
  ) {
    this.store = new ExtensionStore(root)
    this.search = new ResponseSearch(files.searchWorker, this.store, { hits: (extId, hits) => b.emit('extHits', { extId, hits }), status: (s) => b.emit('searchStatus', s) })
    this.buttons = new ExtensionControls(
      () => this.store.list(),
      (list) => b.emit('extControls', list),
      (tabId) => b.tabHidden(tabId),
      (tabId) => (tabId && b.tabs.get(tabId)?.t.keptBy ? 0 : 1),
    )
    this.host = new BackgroundHost(files.extWorker, (id) => this.store.storage(id), (id, m) => this.heard(id, m), (id) => this.bgChanged(id))
    this.traffic = new TrafficGate({
      list: () => this.store.list(),
      running: (id) => this.host.isRunning(id),
      call: (id, handler, info, ms) => this.host.call(id, handler, info, ms),
      told: (id, handler, info) => this.host.send(id, { type: 'done', handler, info }),
      tabOf: (wc) => (wc && !wc.isDestroyed() ? b.byContents(wc)?.t.id : undefined),
    })
    this.pages = new PageLink({
      store: this.store,
      controls: this.buttons,
      host: this.host,
      tabOf: (wc) => b.byContents(wc)?.t.id,
      pageOf: (tabId) => {
        const t = b.tabs.get(tabId)
        return t && !t.asleep ? t.view.webContents : undefined
      },
      log: (extId, line) => this.addLog(extId, line),
    })
    this.host.sync(this.store.list())
  }

  private readonly fromWorker: WorkerTable = {
    handlers: (id, m) => {
      this.traffic.setHandlers(id, m.list)
      this.statesChanged()
    },
    ui: (id, m) => {
      if (m.spec === undefined) return this.buttons.remove(id, m.id)
      if (!this.buttons.set(id, m.id, m.spec)) this.addLog(id, { level: 'warn', from: 'фон', text: `Кнопка «${String(m.id)}» не поставлена: неверный id или кнопок слишком много` })
    },
    log: (id, m) => this.addLog(id, { level: m.level, from: 'фон', text: String(m.text) }),
    storage: (id, m) => {
      if (typeof m.key === 'string' && !this.store.setStorage(id, m.key, m.value)) this.addLog(id, { level: 'error', from: 'фон', text: `Данные не сохранены: слишком много (ключ «${m.key}»)` })
    },
    toTab: (id, m) => this.pages.toTab(id, String(m.tabId), m.msg),
    open: (_id, m) => {
      if (typeof m.url === 'string' && /^https?:\/\//i.test(m.url)) this.b.open(m.url)
    },
    ask: (id, m) => this.host.send(id, { type: 'answer', askId: Number(m.askId), value: this.tabInfos() }),
    app: (id, m) => void this.appCall(id, m),
  }
  /** The app's services given to `ext.app` (they are made after the browser). */
  useApp(host: AppHost): void {
    this.app = new AppActions(host)
  }
  /** A background's call of the app: answered with its value or why not (the background gone meanwhile — nobody to answer). */
  private async appCall(id: string, m: Extract<FromWorker, { type: 'app' }>): Promise<void> {
    const askId = Number(m.askId)
    try {
      const x = this.store.get(id)
      if (!x || !this.app) throw new Error('Приложение ещё запускается')
      const value = await this.app.call(x, String(m.area), String(m.method), Array.isArray(m.args) ? m.args : [])
      this.host.send(id, { type: 'answer', askId, value: value ?? null })
    } catch (e) {
      if (e instanceof BackgroundGone) return
      this.host.send(id, { type: 'answer', askId, error: e instanceof Error ? e.message : String(e) })
    }
  }
  private heard(extId: string, m: FromWorker): void {
    const fn = this.fromWorker[m.type] as ((id: string, x: FromWorker) => void) | undefined
    fn?.(extId, m)
  }
  /** A background started, ran, fell or stopped: what it put goes when it is not running. */
  private bgChanged(extId: string): void {
    if (!this.host.isRunning(extId)) {
      this.traffic.forget(extId)
      this.buttons.dropBackground(extId)
      this.app?.stopped(extId)
    }
    this.statesChanged()
  }
  private tabInfos(): ExtTabInfo[] {
    return [...this.b.tabs.values()].map((t) => ({ id: t.t.id, url: t.t.url, title: t.t.title, audible: !!t.t.audible }))
  }
  private addLog(extId: string, line: Omit<ExtLogLine, 'at'>): void {
    const sec = Math.floor(Date.now() / 1000)
    const r = this.rate.get(extId)
    const n = r?.sec === sec ? r.n + 1 : 1
    this.rate.set(extId, { sec, n })
    if (n > LOG_RATE + 1) return
    const full: ExtLogLine = n > LOG_RATE ? { at: Date.now(), level: 'warn', from: line.from, text: 'Слишком много строк в секунду — часть пропущена' } : { ...line, at: Date.now() }
    const list = this.logs.get(extId) ?? []
    list.push(full)
    if (list.length > LOG_MAX) list.splice(0, list.length - LOG_MAX)
    this.logs.set(extId, list)
    this.b.emit('extLog', { extId, line: full })
  }
  private statesChanged(): void {
    if (this.statesTimer) return
    this.statesTimer = setTimeout(() => {
      this.statesTimer = undefined
      this.b.emit('extStates', this.states())
    }, 50)
  }
  /** The list changed: told, the backgrounds and the pages' search follow. */
  private listChanged(): void {
    this.host.sync(this.store.list())
    this.buttons.changed()
    this.b.emit('extensions', this.store.list())
    this.b.searchChanged()
    this.b.keptChanged()
    this.statesChanged()
  }

  // ---------- the window's calls ----------
  list(): BrowserExtension[] {
    return this.store.list()
  }
  /** Saved from the window (its buttons' places are not the editor's: they change by `place` only). */
  put(x: Partial<BrowserExtension>): BrowserExtension {
    const { places: _places, ...patch } = x && typeof x === 'object' ? x : ({} as Partial<BrowserExtension>)
    const next = this.store.put(patch)
    if (!next.on) this.buttons.dropExtension(next.id)
    this.listChanged()
    return next
  }
  remove(id: string): void {
    const key = String(id)
    this.store.remove(key)
    this.search.forget(key)
    this.buttons.dropExtension(key)
    this.traffic.forget(key)
    this.logs.delete(key)
    this.listChanged()
  }
  reapply(tabId: string): void {
    const t = this.b.tabs.get(String(tabId))
    if (t && !t.asleep) t.view.webContents.reload()
  }
  restart(id: string): void {
    const x = this.store.get(String(id))
    if (x) this.host.restart(x)
  }
  states(): Record<string, BackgroundState> {
    return Object.fromEntries(this.store.list().map((x) => [x.id, { ...this.host.stateOf(x.id), handlers: this.traffic.count(x.id), blocking: this.traffic.blocking(x) }]))
  }
  log(id: string): ExtLogLine[] {
    return this.logs.get(String(id)) ?? []
  }
  clearLog(id: string): void {
    this.logs.delete(String(id))
  }
  controls(): ExtControl[] {
    return this.buttons.list()
  }
  click(extId: string, controlId: string, tabId?: string): void {
    const ext = String(extId)
    const id = String(controlId)
    const tab = typeof tabId === 'string' ? tabId : undefined
    switch (this.buttons.owner(ext, id, tab)) {
      case 'page':
        return this.pages.click(ext, id, tab!)
      case 'background':
        return this.host.send(ext, { type: 'click', control: id, ...(tab ? { tabId: tab } : {}) })
      case undefined:
        return
    }
  }
  change(extId: string, controlId: string, value: number, tabId?: string): void {
    const ext = String(extId)
    const id = String(controlId)
    const tab = typeof tabId === 'string' ? tabId : undefined
    const v = Math.min(100, Math.max(0, Math.round(Number(value) || 0)))
    const owner = this.buttons.owner(ext, id, tab)
    // (drawn turned at once: the script's answer may come later, or never)
    if (owner) this.buttons.setValue(ext, id, v, owner === 'page' ? tab : undefined)
    switch (owner) {
      case 'page':
        return this.pages.change(ext, id, tab!, v)
      case 'background':
        return this.host.send(ext, { type: 'change', control: id, value: v, ...(tab ? { tabId: tab } : {}) })
      case undefined:
        return
    }
  }
  openPage(extId: string): void {
    this.b.showKept(String(extId))
  }
  place(extId: string, controlId: string, place?: ControlPlace): void {
    const x = this.store.get(String(extId))
    if (!x || (place !== undefined && !isControlPlace(place))) return
    const { [String(controlId)]: _was, ...rest } = x.places
    this.store.put({ id: x.id, places: place ? { ...rest, [String(controlId)]: place } : rest })
    this.listChanged()
  }
  hits(id: string): HookHit[] {
    return this.store.hits(String(id))
  }
  clearHits(id: string): void {
    this.search.clearHits(String(id))
  }
  searchSkip(): void {
    this.search.skip()
  }
  searchPause(on: boolean): HookStatus {
    this.search.pause(!!on)
    this.b.searchChanged()
    return this.search.getStatus()
  }
  searchStatus(): HookStatus {
    return this.search.getStatus()
  }
  /** The app closing: the search and the backgrounds stopped. */
  stop(): void {
    this.search.stop()
    this.host.stopAll()
  }
}
