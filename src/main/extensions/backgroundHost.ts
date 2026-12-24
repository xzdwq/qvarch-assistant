import { runsBackground, type BrowserExtension } from '../../shared/extensions/model'
import type { BackgroundStateName } from '../../shared/extensions/api'
import type { TrafficInfo } from '../../shared/extensions/traffic'
import { appMethods } from '../../shared/extensions/appAreas'
import type { ExtSender, FromWorker, ToWorker } from '../../shared/extensions/workerProtocol'
import { ProcessSupervisor } from '../process/processSupervisor'

/** What a background's process says, handed to the extensions' parts (its word unchecked: they check it). */
export type BackgroundListener = (extId: string, m: FromWorker) => void

/** A background as main keeps it. */
interface Bg {
  /** The code and the name it runs with (changed — started anew). */
  code: string
  name: string
  state: BackgroundStateName
  error?: string
  /** Its run (a late word of a run replaced is ignored). */
  gen: number
  /** Calls waiting for its answer (a request's — for a while; a page's question — as long as it takes). */
  calls: Map<number, { ok: (v: unknown) => void; fail: (e: Error) => void; timer?: NodeJS.Timeout }>
  /** When it fell lately (a background falling again and again waits longer before the next start). */
  falls: number[]
  again?: NodeJS.Timeout
}
/** A background lives this long at most before it is started anew (a timer's limit; nobody notices). */
const LIFE_SEC = 7 * 24 * 3600
/** Waits before a fallen background starts again: the more falls in a minute, the longer (up to the last). */
const RESTART_MS = [1000, 3000, 10_000, 30_000]

/**
 * The extensions' backgrounds: a process each (under the ProcessSupervisor) while its extension is on and has the
 * code. A changed code starts it anew; a fallen one starts again by itself (later each time it keeps falling); traffic
 * calls wait for its answer for a while (none — the call fails: the traffic's rules say what then).
 */
export class BackgroundHost {
  private readonly procs: ProcessSupervisor<{ ok: boolean; error?: string }>
  private readonly bgs = new Map<string, Bg>()
  private lastCall = 0
  private lastGen = 0

  constructor(
    workerPath: string,
    private readonly storage: (extId: string) => Record<string, unknown>,
    private readonly listen: BackgroundListener,
    /** A background's state changed. */
    private readonly changed: (extId: string) => void,
  ) {
    this.procs = new ProcessSupervisor<{ ok: boolean; error?: string }>({ script: () => workerPath, serviceName: 'Qvarch Extension', memoryMb: 512, failure: (error) => ({ ok: false, error }), stop: { kind: 'kill' }, restart: 'kill' })
  }

  /** The backgrounds follow the extensions: started (new, changed, turned on), stopped (gone, off, no code). */
  sync(list: readonly BrowserExtension[]): void {
    const want = new Map(list.filter(runsBackground).map((x) => [x.id, x]))
    for (const id of [...this.bgs.keys()]) if (!want.has(id)) this.drop(id)
    for (const x of want.values()) {
      const bg = this.bgs.get(x.id)
      if (!bg || bg.code !== x.background || bg.name !== x.name) this.start(x)
    }
  }
  /** Started anew (the person asked). */
  restart(x: BrowserExtension): void {
    const bg = this.bgs.get(x.id)
    if (bg) bg.falls = []
    if (runsBackground(x)) this.start(x)
  }
  stateOf(extId: string): { state: BackgroundStateName; error?: string } {
    const bg = this.bgs.get(extId)
    return bg ? { state: bg.state, ...(bg.error ? { error: bg.error } : {}) } : { state: 'off' }
  }
  /** Running now (its code ran to the end). */
  isRunning(extId: string): boolean {
    return this.bgs.get(extId)?.state === 'running'
  }
  /** A message to it (starting — it hears it too: its code may wait for an answer; no process — nothing). */
  send(extId: string, m: ToWorker): void {
    if (this.bgs.has(extId)) this.procs.processOf(extId)?.postMessage(m)
  }
  /** A request handed to one of its traffic handlers: its answer (none in `ms`, or it is not running — fails). */
  call(extId: string, handler: string, info: TrafficInfo, ms: number): Promise<unknown> {
    if (!this.isRunning(extId)) return Promise.reject(new Error('фон не работает'))
    return this.called(extId, (callId) => ({ type: 'traffic', callId, handler, info }), ms)
  }
  /** A page script's question: what its background answers (it may ask the person — no limit of time). */
  ask(extId: string, msg: unknown, from: ExtSender): Promise<unknown> {
    return this.called(extId, (callId) => ({ type: 'ask', callId, msg, from }))
  }
  private called(extId: string, message: (callId: number) => ToWorker, ms?: number): Promise<unknown> {
    const bg = this.bgs.get(extId)
    const proc = this.procs.processOf(extId)
    if (!bg || bg.state === 'failed' || !proc) return Promise.reject(new Error('фон не работает'))
    const callId = ++this.lastCall
    return new Promise((ok, fail) => {
      const late = () => {
        bg.calls.delete(callId)
        fail(new Error(`фон не ответил за ${ms} мс`))
      }
      bg.calls.set(callId, { ok, fail, ...(ms === undefined ? {} : { timer: setTimeout(late, ms) }) })
      proc.postMessage(message(callId))
    })
  }
  stopAll(): void {
    for (const id of [...this.bgs.keys()]) this.drop(id)
  }

  private start(x: BrowserExtension): void {
    const was = this.bgs.get(x.id)
    clearTimeout(was?.again)
    this.failCalls(was, 'фон перезапущен')
    const gen = ++this.lastGen
    const bg: Bg = { code: x.background, name: x.name, state: 'starting', gen, calls: new Map(), falls: was?.falls ?? [] }
    this.bgs.set(x.id, bg)
    this.changed(x.id)
    const job: ToWorker = { type: 'start', ext: { id: x.id, name: x.name, code: x.background }, storage: this.storage(x.id), app: appMethods() }
    void this.procs
      .start(x.id, { job, timeoutSec: LIFE_SEC, timeoutError: 'плановый перезапуск', onMessage: (m) => this.heard(x.id, gen, m as FromWorker), exitError: (code) => `процесс фона завершился (код ${code ?? '—'})` })
      .then((r) => this.ended(x, gen, r.error ?? 'процесс фона завершился'))
  }
  private heard(extId: string, gen: number, m: FromWorker): void {
    const bg = this.bgs.get(extId)
    if (!bg || bg.gen !== gen || !m || typeof m !== 'object') return
    switch (m.type) {
      case 'ready':
        bg.state = 'running'
        bg.error = undefined
        return this.changed(extId)
      case 'failed':
        // its code failed at once: no restart (the same code fails again) — until it is changed or restarted by hand
        bg.state = 'failed'
        bg.error = String(m.error)
        this.procs.finish(extId, { ok: false, error: bg.error })
        return this.changed(extId)
      case 'callDone': {
        const c = bg.calls.get(Number(m.callId))
        if (!c) return
        bg.calls.delete(Number(m.callId))
        clearTimeout(c.timer)
        return m.error ? c.fail(new Error(String(m.error))) : c.ok(m.value)
      }
      default:
        return this.listen(extId, m)
    }
  }
  /** Its process ended: a fall — started again later (its code failing at once — not). */
  private ended(x: BrowserExtension, gen: number, error: string): void {
    const bg = this.bgs.get(x.id)
    if (!bg || bg.gen !== gen) return
    this.failCalls(bg, error)
    if (bg.state === 'failed') return
    bg.state = 'failed'
    bg.error = error
    const now = Date.now()
    bg.falls = [...bg.falls.filter((t) => now - t < 60_000), now]
    bg.again = setTimeout(() => this.bgs.get(x.id)?.gen === gen && this.start(x), RESTART_MS[Math.min(bg.falls.length, RESTART_MS.length) - 1])
    this.changed(x.id)
  }
  private drop(id: string): void {
    const bg = this.bgs.get(id)
    if (!bg) return
    clearTimeout(bg.again)
    this.bgs.delete(id)
    this.failCalls(bg, 'фон остановлен')
    this.procs.finish(id, { ok: false, error: 'остановлен' })
    this.changed(id)
  }
  private failCalls(bg: Bg | undefined, why: string): void {
    for (const c of bg?.calls.values() ?? []) {
      clearTimeout(c.timer)
      c.fail(new Error(why))
    }
    bg?.calls.clear()
  }
}
