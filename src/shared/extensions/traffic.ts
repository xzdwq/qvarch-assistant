import { siteMatch } from '../hooks'

/**
 * The browser's traffic as extensions see it: a request at its stages (sent — it may be stopped or sent elsewhere;
 * its headers going out; the answer's headers coming in; done — only told of), the requests an extension's handler takes (its filter), and
 * the extensions' handlers in turn (each sees what the one before left; the first stop or redirect ends it).
 */

/** The stages of a request an extension's handler may take. */
export const TRAFFIC_STAGES = ['request', 'requestHeaders', 'responseHeaders', 'done'] as const
export type TrafficStage = (typeof TRAFFIC_STAGES)[number]
export const isTrafficStage = (s: unknown): s is TrafficStage => (TRAFFIC_STAGES as readonly unknown[]).includes(s)

/** Which requests a handler takes (an empty list — any). */
export interface TrafficFilter {
  /** Address patterns: `*`, a host (app.example.com, *.example.com), or a glob over the address (*://*.example.com/api/*). */
  urls: string[]
  /** Chromium's kinds of resources (mainFrame, subFrame, script, xhr, image, media, …). */
  types: string[]
  /** HTTP methods (GET, POST…). */
  methods: string[]
}
/** A request as a handler gets it. */
export interface TrafficInfo {
  id: number
  url: string
  method: string
  /** Chromium's kind of the resource. */
  type: string
  /** The tab it is of (none — a worker's, the browser's own). */
  tabId?: string
  /** `requestHeaders` stage: what goes out. */
  requestHeaders?: Record<string, string>
  /** `responseHeaders` stage: what came. */
  responseHeaders?: Record<string, string[]>
  /** `responseHeaders` and `done` stages: the answer's status. */
  status?: number
  statusLine?: string
  /** `done` stage: the page that asked (none — not known: a worker's). */
  page?: string
  /** `done` stage: the request's body as text (no files; cut when too long — `bodyCut`). */
  body?: string
  bodyCut?: true
}
/** What a handler (or all of them in turn) decided; nothing — the request goes on as it is. */
export interface TrafficDecision {
  cancel?: boolean
  /** `request` stage: sent to this address instead. */
  redirect?: string
  requestHeaders?: Record<string, string>
  responseHeaders?: Record<string, string[]>
  /** `responseHeaders` stage: the answer's status line instead (HTTP/1.1 403 Forbidden). */
  statusLine?: string
}

const strings = (v: unknown, max: number): string[] => (Array.isArray(v) ? v : v === undefined ? [] : [v]).map((x) => String(x).trim()).filter(Boolean).slice(0, max)
/** A filter as given by a script (one value or a list each; anything else — any). */
export function trafficFilter(raw: unknown): TrafficFilter {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return { urls: strings(r.urls, 100), types: strings(r.types, 20), methods: strings(r.methods, 20).map((m) => m.toUpperCase()) }
}

/** An address glob as a regular expression: `*` — anything; `://*.host` — the host and its subdomains. */
function globRegex(p: string): RegExp {
  const body = p
    .split('*')
    .map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*')
    .replace('://.*\\.', '://(?:[^/]*\\.)?')
  return new RegExp(`^${body}$`, 'i')
}
/** A pattern (see TrafficFilter.urls) made once into a check of addresses. */
function patternCheck(pattern: string): (url: string) => boolean {
  if (pattern === '*' || pattern === '<all_urls>') return () => true
  if (!pattern.includes('://')) return (u) => siteMatch(pattern, u)
  const re = globRegex(pattern)
  return (u) => re.test(u)
}
/** Whether an address fits a pattern. */
export const urlPatternMatch = (pattern: string, url: string): boolean => patternCheck(pattern)(url)
/** A filter made once into a check of requests. */
export function filterCheck(f: TrafficFilter): (r: Pick<TrafficInfo, 'url' | 'type' | 'method'>) => boolean {
  const urls = f.urls.map(patternCheck)
  const types = new Set(f.types.map((t) => t.toLowerCase()))
  const methods = new Set(f.methods)
  return (r) => (!urls.length || urls.some((m) => m(r.url))) && (!types.size || types.has(r.type.toLowerCase())) && (!methods.size || methods.has(r.method.toUpperCase()))
}

const headerMap = (v: unknown): Record<string, string> | undefined =>
  v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, String(x)])) : undefined
const headerLists = (v: unknown): Record<string, string[]> | undefined =>
  v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, (Array.isArray(x) ? x : [x]).map(String)])) : undefined

/** A handler's answer as the stage takes it (what does not fit the stage is dropped; nothing — no change). */
export function trafficDecision(stage: TrafficStage, raw: unknown): TrafficDecision {
  if (!raw || typeof raw !== 'object') return {}
  const r = raw as Record<string, unknown>
  if (r.cancel) return { cancel: true }
  switch (stage) {
    case 'request':
      return typeof r.redirect === 'string' && /^(https?|data):/i.test(r.redirect) ? { redirect: r.redirect } : {}
    case 'requestHeaders': {
      const h = headerMap(r.requestHeaders)
      return h ? { requestHeaders: h } : {}
    }
    case 'responseHeaders': {
      const h = headerLists(r.responseHeaders)
      const line = typeof r.statusLine === 'string' && /^HTTP\/\S+ \d{3}/.test(r.statusLine) ? r.statusLine : undefined
      return { ...(h ? { responseHeaders: h } : {}), ...(line ? { statusLine: line } : {}) }
    }
    case 'done':
      return {}
  }
}

/** One extension's handler of a request at a stage. */
export interface TrafficStep {
  /** Its extension takes the traffic strictly: its failure (an error, no answer in time) stops the request. */
  strict: boolean
  call: (info: TrafficInfo) => Promise<unknown>
}
/**
 * A request through the handlers in turn: each sees the headers as the ones before left them; a stop or a redirect
 * ends it; a handler that fails is passed over — unless its extension is strict (then the request is stopped).
 */
export async function passTraffic(stage: TrafficStage, info: TrafficInfo, steps: readonly TrafficStep[]): Promise<TrafficDecision> {
  const now = { ...info }
  const out: TrafficDecision = {}
  for (const s of steps) {
    let raw: unknown
    try {
      raw = await s.call({ ...now })
    } catch {
      if (s.strict) return { cancel: true }
      continue
    }
    const d = trafficDecision(stage, raw)
    if (d.cancel) return { cancel: true }
    if (d.redirect) return { redirect: d.redirect }
    if (d.requestHeaders) now.requestHeaders = out.requestHeaders = d.requestHeaders
    if (d.responseHeaders) now.responseHeaders = out.responseHeaders = d.responseHeaders
    if (d.statusLine) now.statusLine = out.statusLine = d.statusLine
  }
  return out
}
