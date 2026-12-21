import type { ApiCall, ApiEndpoint, ApiSample } from './model'
import { parseJson } from './internal'
import { apiPath, endpointKey, opOf } from './endpoint'
import { headerList, maskBody, maskUrl } from './secrets'
import { emptyShape, shapeAdd } from './shape'

export const API_MAX_ENDPOINTS = 3000
// (a request's and an answer's example each: thousands of endpoints are kept, and written to the disk)
const SAMPLE_MAX = 8_000

const cut = (s: string | undefined, n = SAMPLE_MAX) => (s === undefined ? undefined : s.length > n ? `${s.slice(0, n)}\n… (обрезано, всего ${s.length} символов)` : s)

// ---------- taking a call in ----------
/** Its answer's body is wanted: the first few calls, then one in 25, and an answer not seen yet. */
export function wantsBody(e: ApiEndpoint | undefined, status: number): boolean {
  if (!e) return true
  return e.res.bodies < 5 || e.count % 25 === 0 || !e.statuses[String(status)]
}
/** A call into the map (a new endpoint — unless the map is full). */
export function addCall(map: Map<string, ApiEndpoint>, c: ApiCall): ApiEndpoint | undefined {
  const { host, path, query } = apiPath(c.url)
  const method = c.method.toUpperCase()
  const op = opOf(path, c.reqBody)
  const key = endpointKey(method, host, path, op)
  let e = map.get(key)
  if (!e) {
    if (map.size >= API_MAX_ENDPOINTS) return undefined
    e = { key, method, host, path, ...(op ? { op } : {}), count: 0, first: c.at, last: c.at, statuses: {}, msSum: 0, msMax: 0, query: [], pages: {}, req: emptyShape(), res: emptyShape() }
    map.set(key, e)
  }
  e.count++
  e.last = c.at
  const st = String(c.status)
  e.statuses[st] = (e.statuses[st] ?? 0) + 1
  e.msSum += c.ms
  e.msMax = Math.max(e.msMax, c.ms)
  for (const q of query) if (!e.query.includes(q) && e.query.length < 60) e.query.push(q)
  const pg = apiPath(c.page)
  const pageKey = pg.host ? pg.path : ''
  if (pageKey && (e.pages[pageKey] !== undefined || Object.keys(e.pages).length < 20)) e.pages[pageKey] = (e.pages[pageKey] ?? 0) + 1
  const rq = parseJson(c.reqBody)
  if (rq !== undefined && e.req.bodies < 200) shapeAdd(e.req, rq)
  const rs = parseJson(c.resBody)
  if (rs !== undefined && e.res.bodies < 200) shapeAdd(e.res, rs)
  const reqHeaders = headerList(c.reqHeaders)
  const resHeaders = headerList(c.resHeaders)
  const sample: ApiSample = {
    at: c.at,
    url: maskUrl(c.url),
    status: c.status,
    ...(c.contentType ? { contentType: c.contentType } : {}),
    ...(c.reqBody !== undefined ? { reqBody: cut(maskBody(c.reqBody)) } : {}),
    ...(c.resBody !== undefined ? { resBody: cut(maskBody(c.resBody)) } : {}),
    ...(reqHeaders ? { reqHeaders } : {}),
    ...(resHeaders ? { resHeaders } : {}),
  }
  const bad = c.status === 0 || c.status >= 400
  if (bad) e.errSample = sample
  // a good call: kept when it has an answer to show (or there is none yet)
  else if (!e.sample || c.resBody !== undefined || e.sample.resBody === undefined) e.sample = sample
  return e
}
