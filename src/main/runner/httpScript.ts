import vm from 'node:vm'
import type { HttpRequest, HttpResponse } from '../../shared/http'
import type { HttpCheckResult } from '../../shared/httpChecks'
import { changedVars } from '../../shared/httpCollection'
import { createPm } from './pmApi'

/**
 * A script of the HTTP section run: `qa` (variables, the log, other requests), `req`, `res`, `pm` (Postman's main
 * calls), the usual JS with `await`. Its `return` value is the result. Pure of processes: the worker runs it in one
 * of its own (`httpScriptWorker`), the tests — here.
 */
export interface ScriptJob {
  code: string
  /** Its name in the log. */
  label: string
  req: HttpRequest
  res?: HttpResponse
  vars: Record<string, string>
  /** The environment's name. */
  env?: string
}
/** What a script asks of the app. */
export type ScriptAsk =
  /** A request of the collection run by its name, path «A/B» or id. */
  | { kind: 'run'; ref: string }
  /** A request of its own sent. */
  | { kind: 'send'; request: AdHocRequest }
  | { kind: 'wait'; ms: number }
export interface AdHocRequest {
  url: string
  method?: string
  headers?: Record<string, string>
  /** A text as it is; anything else — as JSON. */
  body?: unknown
  /** Form fields (x-www-form-urlencoded). */
  form?: Record<string, string>
}
/** The app's answer: what came, the variables changed meanwhile. */
export interface ScriptAnswer {
  res?: HttpResponse
  vars: Record<string, string>
}
export interface ScriptEnd {
  ok: boolean
  value?: unknown
  error?: string
  /** The variables it changed that the app has not been told of yet. */
  vars: Record<string, string>
  /** `pm.test`s. */
  tests: HttpCheckResult[]
}
export interface ScriptWires {
  log: (line: string) => void
  /** `vars` — those the script has changed since the app was told last. */
  ask: (ask: ScriptAsk, vars: Record<string, string>) => Promise<ScriptAnswer>
}
/** Its own work without a pause, ms (the waiting for answers is not counted). */
export const SCRIPT_LIMIT_MS = 5000

const show = (v: unknown) => (typeof v === 'string' ? v : (JSON.stringify(v) ?? String(v)))
const plain = (v: unknown): unknown => (v === undefined ? undefined : (JSON.parse(JSON.stringify(v) ?? 'null') as unknown))

/** An answer as a script sees it. */
export function scriptAnswer(r: HttpResponse) {
  return {
    status: r.status,
    statusText: r.statusText,
    headers: Object.fromEntries(r.headers),
    body: r.body,
    time: r.time,
    json: (): unknown => JSON.parse(r.body),
    /** An event stream's or a socket's (none — an answer of one piece). */
    messages: (r.feed?.messages ?? []).map((m) => ({ dir: m.dir, event: m.event ?? '', id: m.id ?? '', text: m.text, at: m.at, json: (): unknown => JSON.parse(m.text) })),
    header: (name: string) => r.headers.find(([k]) => k.toLowerCase() === String(name).toLowerCase())?.[1],
  }
}
export type SeenAnswer = ReturnType<typeof scriptAnswer>

/** What `qa` and `pm` are made over: the variables, the log, the asking, the work left to wait for. */
export interface ScriptCore {
  job: ScriptJob
  vars: Record<string, string>
  setVar: (name: string, value: unknown) => void
  log: (...a: unknown[]) => void
  ask: (a: ScriptAsk) => Promise<HttpResponse | undefined>
  /** Work the script did not wait for itself: its end is waited for by the run. */
  later: (work: Promise<unknown>) => void
  tests: HttpCheckResult[]
}

export async function runHttpScript(job: ScriptJob, wires: ScriptWires): Promise<ScriptEnd> {
  const vars = { ...job.vars }
  let told = { ...job.vars }
  const pending = new Set<Promise<unknown>>()
  let failed: unknown
  const news = () => {
    const changed = changedVars(told, vars)
    told = { ...vars }
    return changed
  }
  const core: ScriptCore = {
    job,
    vars,
    tests: [],
    setVar: (name, value) => void (vars[String(name)] = show(value)),
    log: (...a) => wires.log(`[${job.label}] ${a.map(show).join(' ')}`),
    ask: async (a) => {
      const got = await wires.ask(a, news())
      Object.assign(vars, got.vars)
      Object.assign(told, got.vars)
      return got.res
    },
    later: (work) => {
      const p: Promise<unknown> = work.catch((e: unknown) => void (failed ??= e)).finally(() => pending.delete(p))
      pending.add(p)
    },
  }
  /** A request a script asked for: waited for by the run when the script itself does not. */
  const asked = (a: ScriptAsk) => {
    const got = core.ask(a).then((r) => scriptAnswer(r!))
    // (its failure is the script's own to catch; one left unwaited still ends before the script does)
    pending.add(got)
    void got.catch(() => undefined).finally(() => pending.delete(got))
    return got
  }
  const qa = {
    set: core.setVar,
    get: (k: string) => vars[String(k)],
    log: core.log,
    run: (ref: string) => asked({ kind: 'run', ref: String(ref) }),
    send: (r: string | AdHocRequest) => asked({ kind: 'send', request: plain(typeof r === 'string' ? { url: r } : r) as AdHocRequest }),
    wait: (ms: number) => core.ask({ kind: 'wait', ms: Number(ms) || 0 }).then(() => undefined),
  }
  const res = job.res && scriptAnswer(job.res)
  const context = vm.createContext({ qa, res, req: plain(job.req), pm: createPm(core), console: { log: core.log, info: core.log, warn: core.log, error: core.log } })
  try {
    const value = plain(await (vm.runInContext(`(async () => {\n${job.code}\n})()`, context, { timeout: SCRIPT_LIMIT_MS, filename: job.label }) as Promise<unknown>))
    while (pending.size) await Promise.allSettled([...pending])
    if (failed !== undefined) throw failed
    return { ok: true, value, vars: news(), tests: core.tests }
  } catch (e) {
    return { ok: false, error: `Скрипт «${job.label}»: ${messageOf(e)}`, vars: news(), tests: core.tests }
  }
}
const codeOf = (e: unknown) => (e && typeof e === 'object' && 'code' in e ? e.code : undefined)
/** (an error of the script's own context is not this one's `Error`) */
const messageOf = (e: unknown): string => (codeOf(e) === 'ERR_SCRIPT_EXECUTION_TIMEOUT' ? `не закончился за ${SCRIPT_LIMIT_MS / 1000} с — похоже на бесконечный цикл` : e && typeof e === 'object' && 'message' in e ? String(e.message) : String(e))
