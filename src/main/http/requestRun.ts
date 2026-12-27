import vm from 'node:vm'
import { runChecks, type HttpCheckResult, type PatternTest } from '../../shared/httpChecks'
import { changedVars } from '../../shared/httpCollection'
import { guardedRequest } from '../../shared/httpGuard'
import { effectiveRequest, folderScripts, foldersOf } from '../../shared/httpInherit'
import { newOauth } from '../../shared/httpOauth'
import { allRequests, BODY_MODES, buildUrl, DEFAULT_HTTP_SETTINGS, findNode, HTTP_METHODS, kv, newAuth, newRequest, type HttpDoc, type HttpMethod, type HttpRequest, type HttpResponse, type HttpRunResult, type HttpRunStep } from '../../shared/http'
import type { AdHocRequest, ScriptAnswer, ScriptAsk, ScriptJob } from '../runner/httpScript'
import { NeedsSignIn, type BrowserSession } from './browserSession'
import type { RunFeed } from './runFeed'
import type { HttpTokens } from './httpTokens'
import type { ScriptPlace, ScriptPlaces } from './scriptHost'
import { sendRequest, type SendTools } from './sendRequest'

/** Who a run is for: its environment (kept as it was at the start), what stops it. */
export interface RunBy {
  env?: string
  signal: AbortSignal
  /** The person is here: a sign-in page may be shown. */
  ask: boolean
  /** The person has said yes to changing requests in a protected environment. */
  sure: boolean
  /** What the run's own request streams (none — a chain's: it is stopped as a whole). */
  feed?: RunFeed
}
export interface RunTools extends SendTools {
  tokens: HttpTokens
  sessions: BrowserSession
  scripts: ScriptPlaces
}
/** What a request played tells of itself on the way. */
interface PlaySays {
  /** The names of its own scripts in the log. */
  pre: string
  post: string
  stage?: (s: 'pre' | 'request' | 'post') => void
  answered: (r: HttpResponse) => void
  feed?: RunFeed
}
/** The run stops: a changing request in a protected environment, the person not asked. */
class NeedsYes extends Error {}

/** A request run by a script that runs a request…: this deep at most (a circle is said, not gone round). */
const DEEP_MAX = 5
const WAIT_MAX_MS = 300_000
/** A check's pattern tried with a time limit (a hard one would hold the whole app). */
const limitedTest: PatternTest = (pattern, text) => vm.runInNewContext('new RegExp(pattern).test(text)', { pattern, text }, { timeout: 1000 }) as boolean
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
/** A pause, cut short by a stop. */
export const pause = (ms: number, stop: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (stop.aborted) return resolve()
    const end = () => (clearTimeout(timer), stop.removeEventListener('abort', end), resolve())
    const timer = setTimeout(end, ms)
    stop.addEventListener('abort', end)
  })

/**
 * Requests run over a collection, one after another (a single one, or a chain's): what goes before each, the sending,
 * the scripts over the answer, the checks; the variables pass on in `vars`. Ended with `close` (its scripts' process).
 */
export class RequestRun {
  private place?: ScriptPlace
  private out!: HttpRunResult
  constructor(
    private readonly doc: HttpDoc,
    private readonly by: RunBy,
    private readonly tools: RunTools,
  ) {}

  close(): void {
    this.place?.close()
  }

  /** One request run; `vars` — changed by its scripts (the next request sees them). */
  async exec(req: HttpRequest, vars: Record<string, string>): Promise<HttpRunResult> {
    const before = { ...vars }
    const out: HttpRunResult = { logs: [], vars: {}, env: this.by.env, chain: [], hasResult: false }
    this.out = out
    try {
      // the requests to run before (each with its own scripts; not their own pre requests — no loops)
      for (const id of req.pre.requests) {
        const p = findNode(this.doc.items, id)
        if (!p || p.type !== 'request' || p.id === req.id) continue
        try {
          await this.step(p, vars)
        } catch (e) {
          out.stage = 'chain'
          throw e
        }
      }
      const answered = (r: HttpResponse) => {
        out.response = r
        const errors = BODY_MODES[req.body.mode].answerErrors?.(r.body)
        if (errors?.length) out.answerErrors = errors
        if (req.checks?.length) this.checked(runChecks(req.checks, r, vars, limitedTest))
      }
      const result = await this.play(req, vars, { pre: 'перед запросом', post: 'обработка', stage: (s) => (out.stage = s), answered, feed: this.by.feed })
      out.result = result
      out.hasResult = result !== undefined
      out.stage = undefined
    } catch (e) {
      out.error = msg(e)
      if (e instanceof NeedsYes) out.needsYes = e.message
      if (e instanceof NeedsSignIn) out.signIn = e.url
    }
    out.vars = changedVars(before, vars)
    return out
  }
  private checked(list: HttpCheckResult[]): void {
    if (list.length) this.out.checks = [...(this.out.checks ?? []), ...list]
  }

  /** Another request on the way (before the main one, or asked for by a script): told in the journal. */
  private async step(p: HttpRequest, vars: Record<string, string>, deep = 0): Promise<HttpResponse> {
    const step: HttpRunStep = { name: p.name, method: p.method, url: buildUrl({ ...p, auth: newAuth('none') }, vars) }
    this.out.chain.push(step)
    let got: HttpResponse | undefined
    try {
      await this.play(p, vars, { pre: p.name, post: p.name, answered: (r) => ((got = r), Object.assign(step, { status: r.status, time: r.time })) }, deep)
    } catch (e) {
      step.error = msg(e)
      throw e
    }
    return got!
  }

  /** A request with what its folders give it: the scripts before (the outermost folder's first), the sending, the scripts over the answer. */
  private async play(req: HttpRequest, vars: Record<string, string>, say: PlaySays, deep = 0): Promise<unknown> {
    this.guard(req, vars)
    const folders = foldersOf(this.doc.items, req.id)
    const scripts = (stage: 'pre' | 'post', own: string, label: string) => [...folderScripts(folders, stage), ...(own.trim() ? [{ code: own, label, own: true }] : [])]
    const pre = scripts('pre', req.pre.script, say.pre)
    if (pre.length) say.stage?.('pre')
    for (const s of pre) await this.script({ code: s.code, label: s.label, req, vars }, deep)
    say.stage?.('request')
    // (the scripts may have changed what a GraphQL text says)
    if (pre.length) this.guard(req, vars)
    const settings = { ...DEFAULT_HTTP_SETTINGS, ...this.doc.settings }
    const { request, session } = await this.tools.sessions.take(await this.authorized(effectiveRequest(req, folders), vars), vars, settings, this.tools, this.by.signal)
    if (session && !deep) this.out.session = session
    const res = await sendRequest(request, vars, settings, this.tools, this.by.signal, say.feed)
    say.answered(res)
    const post = scripts('post', req.post, say.post)
    if (post.length) say.stage?.('post')
    let result: unknown
    for (const s of post) {
      const r = await this.script({ code: s.code, label: s.label, req, res, vars }, deep)
      // (the result is the request's own script's: a folder's `return` is not shown for each of its requests)
      if ('own' in s) result = r
    }
    return result
  }
  private guard(req: HttpRequest, vars: Record<string, string>): void {
    const wants = this.by.sure ? undefined : guardedRequest({ ...this.doc, env: this.by.env }, req, vars)
    if (wants) throw new NeedsYes(wants)
  }
  /** An OAuth authorization turned into the token got for it (one set by hand in the headers — not asked for). */
  private async authorized(r: HttpRequest, vars: Record<string, string>): Promise<HttpRequest> {
    if (r.auth.type !== 'oauth2' || r.headers.some((h) => h.on && h.key.trim().toLowerCase() === 'authorization')) return r
    const token = await this.tools.tokens.get({ oauth: r.auth.oauth ?? newOauth(), vars, env: this.by.env }, this.by.ask, this.by.signal)
    return { ...r, auth: { ...newAuth('bearer'), token } }
  }

  /** A script run; what it changed — in `vars` (the same object the run goes on with). */
  private async script(job: ScriptJob, deep: number): Promise<unknown> {
    // (a script of a request that a script runs: beside the one that waits for it — a place of its own)
    const nested = deep > 0
    const place = nested ? this.tools.scripts() : (this.place ??= this.tools.scripts())
    const env = this.doc.envs?.find((e) => e.id === this.by.env)?.name
    const { vars } = job
    /** (an error of this app's own kind goes on as it is: a script cannot catch a yes it was not given) */
    let refused: NeedsYes | undefined
    try {
      const end = await place.run(
        { ...job, vars: { ...vars }, ...(env ? { env } : {}) },
        {
          log: (line) => this.out.logs.push(line),
          ask: async (ask, changed) => {
            Object.assign(vars, changed)
            const was = { ...vars }
            try {
              const res = await this.asked(ask, job.req, vars, deep + 1)
              return { ...(res ? { res } : {}), vars: changedVars(was, vars) } satisfies ScriptAnswer
            } catch (e) {
              if (e instanceof NeedsYes) refused = e
              throw e
            }
          },
        },
        this.by.signal,
      )
      Object.assign(vars, end.vars)
      this.checked(end.tests)
      if (refused) throw refused
      if (!end.ok) throw new Error(this.by.signal.aborted ? 'Прервано' : end.error)
      return end.value
    } finally {
      if (nested) place.close()
    }
  }
  /** What a script asked for. */
  private async asked(ask: ScriptAsk, from: HttpRequest, vars: Record<string, string>, deep: number): Promise<HttpResponse | undefined> {
    if (deep > DEEP_MAX) throw new Error(`Скрипты запускают запросы друг из друга глубже ${DEEP_MAX} раз — похоже на круг`)
    switch (ask.kind) {
      case 'wait':
        await pause(Math.min(WAIT_MAX_MS, Math.max(0, ask.ms)), this.by.signal)
        return undefined
      case 'run':
        return this.step(this.named(ask.ref, from), vars, deep)
      case 'send':
        return this.step(adHoc(ask.request, from, this.doc), vars, deep)
    }
  }
  /** A request of the collection by its id, its path «A/B/name», or its name (the nearest: the same folder first). */
  private named(ref: string, from: HttpRequest): HttpRequest {
    const byId = findNode(this.doc.items, ref)
    if (byId?.type === 'request') return byId
    const all = allRequests(this.doc.items)
    const found = all.filter((x) => [...x.path, x.req.name].join('/') === ref || x.req.name === ref)
    const own = all.find((x) => x.req.id === from.id)?.path.join('/')
    const near = found.filter((x) => x.path.join('/') === own)
    const pick = near.length === 1 ? near : found
    if (pick.length === 1) return pick[0].req
    throw new Error(found.length ? `Запросов «${ref}» несколько — укажите путь: папка/имя` : `В разделе HTTP нет запроса «${ref}»`)
  }
}

/** A script's own request: sent as the one it is asked from is (certificates, cookies, the time), with no authorization of its own. */
function adHoc(a: AdHocRequest, from: HttpRequest, doc: HttpDoc): HttpRequest {
  const method = String(a.method ?? 'GET').toUpperCase()
  if (!HTTP_METHODS.includes(method as HttpMethod)) throw new Error(`Нет метода «${method}»`)
  const url = String(a.url ?? '')
  const r: HttpRequest = { ...newRequest(url), method: method as HttpMethod, url, auth: newAuth('none'), headers: Object.entries(a.headers ?? {}).map(([k, v]) => kv(k, String(v))), options: effectiveRequest(from, foldersOf(doc.items, from.id)).options }
  if (a.form) r.body = { ...r.body, mode: 'urlencoded', rows: Object.entries(a.form).map(([k, v]) => kv(k, String(v))) }
  else if (typeof a.body === 'string') r.body = { ...r.body, mode: 'raw', text: a.body, rawType: looksJson(a.body) ? 'application/json' : 'text/plain' }
  else if (a.body !== undefined && a.body !== null) r.body = { ...r.body, mode: 'json', text: JSON.stringify(a.body) }
  return r
}
const looksJson = (s: string): boolean => {
  try {
    return typeof JSON.parse(s) === 'object'
  } catch {
    return false
  }
}
