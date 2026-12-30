import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_HTTP_SETTINGS, buildUrl, emptyHttpDoc, findNode, newAuth, stopReason, type HttpDoc, type HttpFolder, type HttpKV, type HttpRequest, type HttpRunResult } from '../shared/http'
import { CHAIN_LIMITS, type ChainEnd, type ChainPlan, type ChainStep } from '../shared/httpChainPlan'
import { importInto } from '../shared/httpCollection'
import { docVarMap, envById, takeDocVars } from '../shared/httpEnv'
import type { FeedNews } from '../shared/httpFeed'
import { guardedMessage, guardQuestion } from '../shared/httpGuard'
import type { OAuthConfig, TokenAct } from '../shared/httpOauth'
import { isSocketUrl, SOCKET_METHOD } from '../shared/httpSocket'
import { readJsonFile, writeJsonAtomic } from './fsAtomic'
import { BrowserSession } from './http/browserSession'
import { HttpHistory } from './http/httpHistory'
import { hasPlainAuth, openDoc, sealDoc } from './http/httpSecrets'
import { HttpTokens, type SignIn } from './http/httpTokens'
import { pause, RequestRun, type RunTools } from './http/requestRun'
import { RunFeed } from './http/runFeed'
import { scriptsHere, type ScriptPlaces } from './http/scriptHost'
import { bodyText } from './http/answerText'

/** What the client takes of the app (none — the tests': no sign-in window, no browser, the scripts right here). */
export interface HttpClientTools {
  signIn?: SignIn
  /** The built-in browser's cookies for an address, as a Cookie header. */
  cookies?: (url: string) => Promise<string>
  scripts?: ScriptPlaces
}
/** How a run is asked for. */
export interface RunAsk {
  runId?: string
  /** A sign-in page may be shown. */
  ask?: boolean
  /** The person has said yes to changing requests in a protected environment. */
  sure?: boolean
  /** Told of an answer that comes as messages, as it comes; it goes on till it is stopped — or (`limited`) to its limits. */
  watch?: (news: FeedNews) => void
  limited?: boolean
}
/** A run on its way: how it is stopped, its open stream (a single request's), its environment. */
interface Going {
  ctl: AbortController
  feed?: RunFeed
  /** The question before a message is sent by hand (undefined — nothing to ask, or the person has said yes). */
  asks?: string
}
type OnStep = (step: ChainStep) => void

/**
 * The HTTP section's backend: the collection (data/http.json, empty at the first start) and running a
 * request here — no browser limits (CORS), the scripts in a process of their own.
 */
export class HttpClient {
  private file: string
  private tools: RunTools
  readonly history: HttpHistory
  constructor(root: string, own: HttpClientTools = {}) {
    this.file = join(root, 'http.json')
    this.history = new HttpHistory(join(root, 'http-history'))
    this.tools = {
      tokens: new HttpTokens(join(root, 'http-tokens.json'), own.signIn ?? (() => Promise.reject(new Error('Вход через браузер здесь недоступен')))),
      scripts: own.scripts ?? scriptsHere,
      sessions: new BrowserSession(),
      cookies: own.cookies ?? (() => Promise.resolve('')),
      hold: (bytes) => this.history.hold(bytes),
    }
  }

  load(): HttpDoc {
    if (!existsSync(this.file)) {
      const doc = emptyHttpDoc()
      this.save(doc)
      return doc
    }
    // a broken file is set aside (not overwritten by the next save)
    const d = readJsonFile<HttpDoc>(this.file)
    if (!d) return emptyHttpDoc()
    const items = Array.isArray(d.items) ? d.items : []
    const doc = openDoc({ v: 1, items, vars: Array.isArray(d.vars) ? d.vars : [], envs: Array.isArray(d.envs) ? d.envs : [], ...(d.env ? { env: d.env } : {}), settings: { ...DEFAULT_HTTP_SETTINGS, ...d.settings } })
    // (tokens and passwords written before they were encrypted: at once, not at the next change)
    if (hasPlainAuth(items)) this.save(doc)
    return doc
  }

  save(doc: HttpDoc): void {
    writeJsonAtomic(this.file, sealDoc(doc), 2)
    for (const cb of this.savedListeners) cb()
  }
  private savedListeners: Array<() => void> = []
  /** Told when the collection is saved (by the window, a run's variables, an import). */
  onSaved(cb: () => void): void {
    this.savedListeners.push(cb)
  }

  /** An authorization's token by hand: what is kept, got now (the sign-in page shown when needed), forgotten. */
  async token(act: TokenAct, oauth: OAuthConfig, doc: HttpDoc): Promise<{ expires: number } | undefined> {
    const a = { oauth, vars: docVarMap(doc), env: doc.env }
    const { tokens } = this.tools
    if (act === 'forget') tokens.forget(a)
    if (act === 'get') await tokens.get(a, true)
    return tokens.state(a)
  }

  /**
   * A recorded chain comes in (from the browser): its folder on top, its variables set (secret ones stay secret).
   */
  import(folder: HttpFolder, vars: HttpKV[]): void {
    const doc = this.load()
    importInto(doc, folder, vars)
    this.save(doc)
  }

  /** Running requests (a single one or a chain) — each can be stopped. */
  private going = new Map<string, Going>()
  /** An open stream ends with what has come (the run goes on over it); asked again, or nothing open — all is cut off. */
  abort(runId: string): void {
    const run = this.going.get(runId)
    if (run && !run.feed?.finish()) run.ctl.abort()
  }
  /** A message into a run's open socket: the question first in a protected environment (one yes is for the whole connection). */
  say(runId: string, text: string, sure: boolean): string | undefined {
    const run = this.going.get(runId)
    if (!run?.feed) throw new Error('Соединение уже закрыто')
    if (run.asks && !sure) return run.asks
    run.asks = undefined
    run.feed.send(text)
    return undefined
  }
  /** Work that can be stopped by its id, its scripts' process let go at the end. */
  private async stoppable<T>(doc: HttpDoc, o: RunAsk, work: (run: RequestRun, signal: AbortSignal) => Promise<T>, feed?: RunFeed): Promise<T> {
    const ctl = new AbortController()
    if (o.runId) this.going.set(o.runId, { ctl, feed, asks: o.sure ? undefined : guardedMessage(doc) })
    const run = new RequestRun(doc, { env: doc.env, signal: ctl.signal, ask: !!o.ask, sure: !!o.sure, feed }, this.tools)
    try {
      return await work(run, ctl.signal)
    } finally {
      run.close()
      if (o.runId) this.going.delete(o.runId)
    }
  }

  /** Runs a request (its pre requests and scripts first), with the collection's variables. */
  async run(req: HttpRequest, doc: HttpDoc, o: RunAsk = {}): Promise<HttpRunResult> {
    const wants = o.sure ? undefined : guardQuestion(doc, [req])
    if (wants) return { logs: [], vars: {}, chain: [], hasResult: false, error: wants, needsYes: wants }
    const work = async (run: RequestRun) => {
      const out = await run.exec(req, docVarMap(doc))
      // the variables set by the scripts stay in the collection — merged into the file as it is now (the window's
      // copy of the whole collection, sent at the start, would undo what a chain running meanwhile wrote)
      this.mergeVars(doc.env, out.vars)
      this.keep(req, doc, out)
      return out
    }
    return this.stoppable(doc, o, work, new RunFeed(o.watch, !!o.watch && !o.limited))
  }

  /**
   * A folder's requests one after another (for each row of its table), the variables passing on (a token, an id).
   * Runs here, not in the window — it goes on whatever the window shows; a failed step is tried again as the plan
   * says; stops on what `stopOn` names, or when asked (abort). Each step is reported as it ends; the variables go
   * into the collection's file after each (only them — the requests may be being edited meanwhile).
   */
  async chain(plan: ChainPlan, doc: HttpDoc, o: RunAsk, onStep: OnStep): Promise<ChainEnd> {
    const reqs = plan.ids.map((id) => findNode(doc.items, id)).filter((n): n is HttpRequest => n?.type === 'request')
    const wants = o.sure ? undefined : guardQuestion(doc, reqs)
    if (wants) return { needsYes: wants }
    const rows = plan.rows ?? [{}]
    const picked = plan.onlyRows ?? rows.map((_, i) => i)
    const vars = docVarMap(doc)
    return this.stoppable(doc, o, async (run, signal) => {
      let failedRows = 0
      for (const row of picked) {
        // (a row's values over the others — for its steps only; what the scripts set goes on to the next rows)
        const own = { ...vars, ...rows[row] }
        const why = await this.pass(run, plan, row, reqs, doc, own, vars, signal, onStep)
        if (signal.aborted) return { stopped: 'Прервано' }
        if (!why) continue
        if (!plan.rows) return { stopped: `Остановлено на ${why}` }
        if (!plan.rowsGoOn) return { stopped: `Остановлено: строка ${row + 1}, ${why}` }
        failedRows++
      }
      return failedRows ? { stopped: `Не дошли до конца строк: ${failedRows} из ${picked.length}` } : {}
    })
  }
  /** One pass over the steps: why it stopped (undefined — it went through). */
  private async pass(run: RequestRun, plan: ChainPlan, row: number, reqs: HttpRequest[], doc: HttpDoc, own: Record<string, string>, vars: Record<string, string>, signal: AbortSignal, onStep: OnStep): Promise<string | undefined> {
    for (const [index, req] of reqs.entries()) {
      if (signal.aborted) return 'Прервано'
      const { out, tries } = await this.tried(run, plan, req, own, signal)
      Object.assign(vars, out.vars)
      this.mergeVars(doc.env, out.vars)
      this.keep(req, doc, out)
      onStep({ row, index, id: req.id, tries, out })
      const why = signal.aborted ? 'Прервано' : stopReason(plan.stopOn, out)
      if (why) return `№${index + 1}: ${why}`
    }
    return undefined
  }
  /** A step, tried again while it fails as the plan names (never one that waits for the person's yes). */
  private async tried(run: RequestRun, plan: ChainPlan, req: HttpRequest, vars: Record<string, string>, signal: AbortSignal): Promise<{ out: HttpRunResult; tries: number }> {
    const times = Math.min(plan.retry?.times ?? 0, CHAIN_LIMITS.retries)
    for (let tries = 1; ; tries++) {
      const out = await run.exec(req, vars)
      const again = plan.retry && tries <= times && !out.needsYes && !signal.aborted && stopReason(plan.retry.on, out)
      if (!again) return { out, tries }
      await pause(plan.retry!.waitSec * 1000, signal)
      if (signal.aborted) return { out, tries }
    }
  }

  /** A run of the collection's request goes into its history (a note's request has none; one that never went out — no). */
  private keep(req: HttpRequest, doc: HttpDoc, out: HttpRunResult): void {
    const history = doc.settings?.history ?? DEFAULT_HTTP_SETTINGS.history
    if (!history || !findNode(doc.items, req.id) || !(out.response || out.stage === 'request')) return
    const r = out.response
    const url = r?.url ?? buildUrl({ ...req, auth: newAuth('none') }, { ...docVarMap(doc), ...out.vars })
    this.history.add(req.id, { method: isSocketUrl(url) ? SOCKET_METHOD : req.method, url, env: doc.env && envById(doc, doc.env)?.name, status: r?.status, time: r?.time, size: r?.size, error: out.error }, r)
  }
  /** A kept run as a run's outcome. */
  kept(request: string, id: string): HttpRunResult | undefined {
    const got = this.history.open(request, id)
    return got && { response: got.answer && { ...got.answer, body: bodyText(got.bytes, got.answer.size) }, error: got.item.error, hasResult: false, logs: [], vars: {}, chain: [] }
  }
  /** The variables a run changed — into the file as they are now (nothing else of it touched; none — not written). */
  private mergeVars(env: string | undefined, changed: Record<string, string>): void {
    if (!Object.keys(changed).length) return
    const disk = this.load()
    if (takeDocVars(disk, env, changed)) this.save(disk)
  }
}
