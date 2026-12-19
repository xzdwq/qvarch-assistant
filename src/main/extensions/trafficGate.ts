import type { OnBeforeSendHeadersListenerDetails, Session, WebContents } from 'electron'
import { runsBackground, sitesMatch, type BrowserExtension } from '../../shared/extensions/model'
import { filterCheck, isTrafficStage, passTraffic, trafficFilter, type TrafficDecision, type TrafficInfo, type TrafficStage, type TrafficStep } from '../../shared/extensions/traffic'

/** How long a background may think over one request (then: strict — stopped, else — let through as it was). */
const CALL_MS = 2000

/** One handler of an extension's background, its filter made into a check. */
interface Handler {
  id: string
  stage: TrafficStage
  takes: ReturnType<typeof filterCheck>
}
/** What the gate asks of the extensions' parts. */
export interface TrafficDeps {
  list(): readonly BrowserExtension[]
  running(extId: string): boolean
  call(extId: string, handler: string, info: TrafficInfo, ms: number): Promise<unknown>
  /** A page's tab (none — not a tab's: a worker's, the browser's own). */
  tabOf(wc: WebContents | undefined): string | undefined
}
/** What every request's outgoing headers get before the extensions see them (the browser's own: «I am Chrome»). */
export type BaseHeaders = (d: OnBeforeSendHeadersListenerDetails) => Record<string, string>

/** The fields of a request every stage of Chromium's gives. */
type Details = { id: number; url: string; method: string; resourceType: string; webContents?: WebContents }

/**
 * The browser's traffic through its extensions: one listener per stage on the profile's session (Chromium takes one
 * only — the browser's own work at a stage goes first here too). A request goes through the handlers of the
 * extensions that take it, in the extensions' order. A strict extension's sites see no traffic while its background
 * does not run (before it has said what it watches it is not known which requests are its — every one of its sites'
 * pages, its own sites none given — every one, is stopped).
 */
export class TrafficGate {
  private readonly handlers = new Map<string, Handler[]>()

  constructor(private readonly deps: TrafficDeps) {}

  /** A background's handlers now (its word checked). */
  setHandlers(extId: string, raw: unknown): void {
    const list = Array.isArray(raw) ? raw : []
    const ok: Handler[] = []
    for (const h of list.slice(0, 200)) {
      const r = h && typeof h === 'object' ? (h as Record<string, unknown>) : {}
      if (typeof r.id === 'string' && isTrafficStage(r.stage)) ok.push({ id: r.id, stage: r.stage, takes: filterCheck(trafficFilter(r.filter)) })
    }
    if (ok.length) this.handlers.set(extId, ok)
    else this.handlers.delete(extId)
  }
  /** Its background gone or stopped: its handlers with it. */
  forget(extId: string): void {
    this.handlers.delete(extId)
  }
  count(extId: string): number {
    return this.handlers.get(extId)?.length ?? 0
  }
  /** A strict extension whose background does not run now: its sites' traffic is stopped. */
  blocking(x: BrowserExtension): boolean {
    return x.strict && runsBackground(x) && !this.deps.running(x.id)
  }

  /** The gate put onto the session's stages. */
  wire(ses: Session, base: BaseHeaders): void {
    ses.webRequest.onBeforeRequest((d, cb) => {
      void this.pass('request', d, {}).then((r) => cb(r.cancel ? { cancel: true } : r.redirect ? { redirectURL: r.redirect } : {}))
    })
    ses.webRequest.onBeforeSendHeaders((d, cb) => {
      const requestHeaders = base(d)
      void this.pass('requestHeaders', d, { requestHeaders }).then((r) => cb(r.cancel ? { cancel: true } : { requestHeaders: r.requestHeaders ?? requestHeaders }))
    })
    ses.webRequest.onHeadersReceived((d, cb) => {
      const responseHeaders = d.responseHeaders ?? {}
      void this.pass('responseHeaders', d, { responseHeaders, status: d.statusCode, statusLine: d.statusLine }).then((r) =>
        cb(r.cancel ? { cancel: true } : { ...(r.responseHeaders ? { responseHeaders: r.responseHeaders } : {}), ...(r.statusLine ? { statusLine: r.statusLine } : {}) }),
      )
    })
  }

  /** A request at a stage through the extensions that take it (none — nothing to wait for). */
  private pass(stage: TrafficStage, d: Details, extra: Partial<TrafficInfo>): Promise<TrafficDecision> {
    const page = d.webContents && !d.webContents.isDestroyed() ? d.webContents.getURL() : ''
    const req = { url: d.url, method: d.method, type: d.resourceType }
    const steps: TrafficStep[] = []
    for (const x of this.deps.list()) {
      if (!x.on) continue
      if (this.blocking(x)) {
        if (!x.sites.length || sitesMatch(x.sites, d.url) || (page && sitesMatch(x.sites, page))) return Promise.resolve({ cancel: true })
        continue
      }
      for (const h of this.handlers.get(x.id) ?? []) {
        if (h.stage === stage && h.takes(req)) steps.push({ strict: x.strict, call: (info) => this.deps.call(x.id, h.id, info, CALL_MS) })
      }
    }
    if (!steps.length) return Promise.resolve({})
    const tabId = this.deps.tabOf(d.webContents)
    return passTraffic(stage, { id: d.id, ...req, ...(tabId ? { tabId } : {}), ...extra }, steps)
  }
}
