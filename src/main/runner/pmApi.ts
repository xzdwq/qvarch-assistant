import { fill } from '../../shared/httpFill'
import { scriptAnswer, type AdHocRequest, type ScriptCore } from './httpScript'
import { expectOf } from './pmExpect'

/**
 * `pm` — the part of Postman's script API its collections use most, over this app's own: variables (every scope —
 * the same variables here: an environment's name goes into it, the rest — into the common ones), the answer,
 * `pm.test` / `pm.expect`, `pm.sendRequest`.
 */
type Done = (error: unknown, answer?: unknown) => void

/** The named values of a scope (all of them — this run's variables). */
function scopeOf(core: ScriptCore, name?: string) {
  const { vars } = core
  return {
    name,
    get: (k: string) => vars[String(k)],
    set: core.setVar,
    // (a variable is not taken away by a script: it is emptied)
    unset: (k: string) => void (Object.hasOwn(vars, String(k)) && core.setVar(k, '')),
    has: (k: string) => !!vars[String(k)],
    toObject: () => ({ ...vars }),
    replaceIn: (text: string) => fill(String(text), vars),
  }
}

/** Headers as Postman's lists. */
const headerList = (pairs: ReadonlyArray<readonly [string, string]>) => {
  const get = (name: string) => pairs.find(([k]) => k.toLowerCase() === String(name).toLowerCase())?.[1]
  return { get, has: (name: string) => get(name) !== undefined, toObject: () => Object.fromEntries(pairs), all: () => pairs.map(([key, value]) => ({ key, value })) }
}

function responseOf(r: NonNullable<ScriptCore['job']['res']>) {
  const seen = scriptAnswer(r)
  const headers = headerList(r.headers)
  const words = (assert: (ok: boolean, says: string) => void) => ({
    status: (want: unknown) => assert(typeof want === 'number' ? r.status === want : r.statusText === want, `статус ${String(want)}, а пришёл ${r.status} ${r.statusText}`),
    header: (name: unknown, ...value: unknown[]) => assert(headers.has(String(name)) && (!value.length || headers.get(String(name)) === value[0]), `заголовок ${String(name)}${value.length ? ` = ${String(value[0])}` : ''}`),
    jsonBody: (...path: unknown[]) => assert(jsonHas(r.body, path[0]), `JSON${path.length ? ` с полем ${String(path[0])}` : ''}`),
  })
  const to = expectOf(`${r.status} ${r.statusText}`.trim(), 'ответ', words)
  // («to.be.ok» of an answer is about its status, not about a value)
  const about = (name: string, test: (s: number) => boolean) =>
    Object.defineProperty(to, name, {
      get: () => {
        if (!test(r.status)) throw new Error(`ответ: ожидалось ${name}, а пришёл ${r.status}`)
        return to
      },
    })
  about('ok', (s) => s >= 200 && s < 300)
  about('success', (s) => s >= 200 && s < 300)
  about('error', (s) => s >= 400)
  about('clientError', (s) => s >= 400 && s < 500)
  about('serverError', (s) => s >= 500)
  return { code: r.status, status: r.statusText, responseTime: r.time, responseSize: r.size, headers, text: () => r.body, json: seen.json, to }
}
function jsonHas(body: string, path: unknown): boolean {
  try {
    const v = JSON.parse(body) as unknown
    if (path === undefined) return true
    return String(path).split(/[.[\]]+/).filter(Boolean).reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], v) !== undefined
  } catch {
    return false
  }
}

/** Postman's request (`{url, method, header, body: {mode, raw | urlencoded}}`) as this app's. */
function requestOf(r: string | Record<string, unknown>): AdHocRequest {
  if (typeof r === 'string') return { url: r }
  const rows = (list: unknown): Record<string, string> => {
    if (typeof list === 'string') return Object.fromEntries(list.split(/\r?\n/).flatMap((l) => /^\s*([^:]+?)\s*:\s*(.*)$/.exec(l)?.slice(1, 3).length ? [/^\s*([^:]+?)\s*:\s*(.*)$/.exec(l)!.slice(1, 3) as [string, string]] : []))
    if (Array.isArray(list)) return Object.fromEntries(list.filter((x: { disabled?: boolean }) => !x.disabled).map((x: { key: string; value: unknown }) => [x.key, String(x.value ?? '')]))
    return Object.fromEntries(Object.entries((list ?? {}) as object).map(([k, v]) => [k, String(v)]))
  }
  const body = r.body as { mode?: string; raw?: unknown; urlencoded?: unknown } | string | undefined
  const url = r.url as string | { raw?: string }
  const sent = typeof body === 'string' ? { body } : body?.mode === 'urlencoded' ? { form: rows(body.urlencoded) } : body?.raw !== undefined ? { body: body.raw } : {}
  return { url: typeof url === 'string' ? url : String(url?.raw ?? url), method: r.method ? String(r.method) : 'GET', headers: rows(r.header ?? r.headers), ...sent }
}

export function createPm(core: ScriptCore) {
  const { job, tests } = core
  const failed = (label: string, e: unknown) => tests.push({ label, ok: false, got: e && typeof e === 'object' && 'message' in e ? String(e.message) : String(e) })
  /** A named check: its function throws (or its promise fails) — it does not hold. */
  function test(name: string, fn: (done: (e?: unknown) => void) => unknown): void {
    const label = String(name)
    try {
      const got = fn.length ? new Promise<void>((ok, no) => void fn((e) => (e ? no(e) : ok()))) : fn(() => undefined)
      if (got && typeof (got as Promise<unknown>).then === 'function') core.later(Promise.resolve(got).then(() => void tests.push({ label, ok: true }), (e: unknown) => void failed(label, e)))
      else tests.push({ label, ok: true })
    } catch (e) {
      failed(label, e)
    }
  }
  /** Postman's own way (a callback) and `await` alike. */
  function sendRequest(r: string | Record<string, unknown>, done?: Done): Promise<unknown> | undefined {
    const got = core.ask({ kind: 'send', request: JSON.parse(JSON.stringify(requestOf(r))) as AdHocRequest }).then((a) => responseOf(a!))
    if (!done) return got
    core.later(got.then((a) => done(null, a), (e: unknown) => done(e)))
    return undefined
  }
  const req = job.req
  const on = (rows: typeof req.headers) => rows.filter((h) => h.on && h.key).map((h) => [h.key, h.value] as const)
  const variables = scopeOf(core)
  return {
    variables,
    environment: scopeOf(core, job.env),
    collectionVariables: variables,
    globals: variables,
    iterationData: variables,
    info: { requestName: req.name, requestId: req.id, eventName: job.res ? 'test' : 'prerequest' },
    request: { method: req.method, url: Object.assign(Object(req.url) as object, { toString: () => req.url }), headers: headerList(on(req.headers)), body: { mode: req.body.mode, raw: req.body.text } },
    ...(job.res ? { response: responseOf(job.res) } : {}),
    test,
    expect: (v: unknown, note?: string) => expectOf(v, note),
    sendRequest,
  }
}
