import { webcrypto } from 'node:crypto'
import vm from 'node:vm'
import { isTrafficStage, type TrafficInfo, type TrafficStage } from '../../shared/extensions/traffic'
import type { ExtSender, ExtTabInfo, FromWorker, LogLevel, ToWorker } from '../../shared/extensions/workerProtocol'
import { plain, show } from './sandbox'

/**
 * An extension's background — a process of its own while the extension is on. Its code runs once in a context of
 * its own with `ext` (its buttons, its pages, its data, the traffic it takes) and the usual timers, fetch and
 * console; the handlers it leaves behind are called by main's messages for as long as it lives.
 */
const port = process.parentPort
const post = (m: FromWorker) => port.postMessage(m)

type Handler = { stage: TrafficStage; filter: unknown; fn: (info: TrafficInfo) => unknown }
const handlers = new Map<string, Handler>()
const clicks = new Map<string, (tabId?: string) => unknown>()
const changes = new Map<string, (value: number, tabId?: string) => unknown>()
const listeners: Array<(msg: unknown, from: ExtSender) => unknown> = []
const asks = new Map<number, { ok: (v: unknown) => void; fail: (e: Error) => void }>()
let storage: Record<string, unknown> = {}
let lastAsk = 0
let lastHandler = 0
let handlersSaid = false
/** How long the background's code may run at start: its synchronous part, and with its top-level awaits. */
const START_SYNC_MS = 10_000
const START_ASYNC_MS = 30_000

/** A line of its console. */
const log = (level: LogLevel) => (...a: unknown[]) => post({ type: 'log', level, text: a.map(show).join(' ').slice(0, 20_000) })
const fail = (where: string, e: unknown) => log('error')(`${where}:`, e instanceof Error ? (e.stack ?? e.message) : e)
/** A promise of any realm (the extension's code makes its own in its context: `instanceof Promise` misses them). */
const isThenable = (v: unknown): v is PromiseLike<unknown> => !!v && typeof (v as { then?: unknown }).then === 'function'
/** A callback of the extension's run (its error — into its console, never the process down). */
function guard<A extends unknown[]>(where: string, fn: (...a: A) => unknown): (...a: A) => void {
  return (...a) => {
    try {
      const r = fn(...a)
      if (isThenable(r)) r.then(undefined, (e: unknown) => fail(where, e))
    } catch (e) {
      fail(where, e)
    }
  }
}
// what its timers and promises leave unhandled goes into its console: the background stays up
process.on('uncaughtException', (e) => fail('ошибка', e))
process.on('unhandledRejection', (e) => fail('необработанная ошибка в обещании', e))
/** What it takes now said to main (once per turn, whatever changed in it). */
function sayHandlers(): void {
  if (handlersSaid) return
  handlersSaid = true
  queueMicrotask(() => {
    handlersSaid = false
    post({ type: 'handlers', list: [...handlers].map(([id, h]) => ({ id, stage: h.stage, filter: plain(h.filter) as never })) })
  })
}
function onTraffic(stage: TrafficStage) {
  return (filter: unknown, fn: (info: TrafficInfo) => unknown): (() => void) => {
    if (typeof fn !== 'function') throw new TypeError('ext.traffic: нужен обработчик (функция)')
    const id = `h${++lastHandler}`
    handlers.set(id, { stage, filter, fn })
    sayHandlers()
    return () => {
      handlers.delete(id)
      sayHandlers()
    }
  }
}
function ask(op: 'tabs'): Promise<unknown> {
  const askId = ++lastAsk
  return new Promise((ok, fail) => {
    asks.set(askId, { ok, fail })
    post({ type: 'ask', askId, op })
  })
}

/** What its code works with. */
const ext = {
  id: '',
  name: '',
  /** A page script's message: `fn(msg, { tabId, url })`. */
  onMessage: (fn: (msg: unknown, from: ExtSender) => unknown) => void listeners.push(fn),
  tabs: {
    list: () => ask('tabs') as Promise<ExtTabInfo[]>,
    send: (tabId: string, msg: unknown) => post({ type: 'toTab', tabId: String(tabId), msg: plain(msg) }),
    open: (url: string) => post({ type: 'open', url: String(url) }),
  },
  ui: {
    /** A button put / changed: `{ text, icon, title, place: 'bar' | 'tab', active, order }`. */
    set: (id: string, spec: unknown) => post({ type: 'ui', id: String(id), spec: plain(spec) }),
    remove: (id: string) => post({ type: 'ui', id: String(id) }),
    onClick: (id: string, fn: (tabId?: string) => unknown) => void clicks.set(String(id), fn),
    /** A button with `value`: the wheel over it changed the value (0–100). */
    onChange: (id: string, fn: (value: number, tabId?: string) => unknown) => void changes.set(String(id), fn),
  },
  storage: {
    get: (key: string) => storage[key],
    all: () => ({ ...storage }),
    set: (key: string, value: unknown) => {
      const v = value === undefined ? undefined : plain(value)
      if (v === undefined) delete storage[key]
      else storage[key] = v
      post({ type: 'storage', key: String(key), value: v })
    },
  },
  traffic: {
    /** A request before it goes: `{ cancel: true }` or `{ redirect: url }`. */
    onRequest: onTraffic('request'),
    /** Its headers going out: `{ requestHeaders }` (all of them, changed) or `{ cancel: true }`. */
    onRequestHeaders: onTraffic('requestHeaders'),
    /** The answer's headers: `{ responseHeaders, statusLine }` or `{ cancel: true }`. */
    onResponseHeaders: onTraffic('responseHeaders'),
  },
}

const MSG: { [K in ToWorker['type']]: (m: Extract<ToWorker, { type: K }>) => void } = {
  start: (m) => void start(m),
  traffic: (m) => void traffic(m),
  click: (m) => {
    const fn = clicks.get(m.control)
    if (fn) guard(`кнопка «${m.control}»`, fn)(m.tabId)
  },
  change: (m) => {
    const fn = changes.get(m.control)
    if (fn) guard(`кнопка «${m.control}»`, fn)(m.value, m.tabId)
  },
  message: (m) => {
    for (const fn of listeners) guard('ext.onMessage', fn)(m.msg, m.from)
  },
  answer: (m) => {
    const a = asks.get(m.askId)
    asks.delete(m.askId)
    if (m.error) a?.fail(new Error(m.error))
    else a?.ok(m.value)
  },
  storage: (m) => {
    if (m.value === undefined) delete storage[m.key]
    else storage[m.key] = m.value
  },
}
port.on('message', (e: { data: ToWorker }) => {
  const m = e.data
  if (m && Object.hasOwn(MSG, m.type)) (MSG[m.type] as (x: ToWorker) => void)(m)
})

async function start(m: Extract<ToWorker, { type: 'start' }>): Promise<void> {
  ext.id = m.ext.id
  ext.name = m.ext.name
  storage = { ...m.storage }
  const console = { log: log('log'), info: log('log'), debug: log('log'), warn: log('warn'), error: log('error') }
  const ctx = vm.createContext({ ext, console, setTimeout, setInterval, clearTimeout, clearInterval, queueMicrotask, fetch, Headers, Request, Response, AbortController, URL, URLSearchParams, TextEncoder, TextDecoder, structuredClone, atob, btoa, crypto: webcrypto })
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const run = new vm.Script(`(async () => {\n${m.ext.code}\n})()`, { filename: `${m.ext.name || 'расширение'} (фон).js`, lineOffset: -1 })
    // (the vm's timeout bounds only its synchronous part: a top-level await that never settles is bounded here)
    const started = run.runInContext(ctx, { timeout: START_SYNC_MS }) as Promise<unknown>
    const hung = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Фон не запустился за ${START_ASYNC_MS / 1000} с: его код ждёт обещание, которое не выполняется`)), START_ASYNC_MS)
    })
    await Promise.race([started, hung])
    sayHandlers()
    post({ type: 'ready' })
  } catch (e) {
    post({ type: 'failed', error: e instanceof Error ? (e.stack ?? e.message) : String(e) })
  } finally {
    clearTimeout(timer)
  }
}

async function traffic(m: Extract<ToWorker, { type: 'traffic' }>): Promise<void> {
  const h = handlers.get(m.handler)
  if (!h || !isTrafficStage(h.stage)) return post({ type: 'trafficDone', callId: m.callId })
  try {
    post({ type: 'trafficDone', callId: m.callId, value: plain(await h.fn(m.info)) })
  } catch (e) {
    fail(`ext.traffic (${h.stage})`, e)
    post({ type: 'trafficDone', callId: m.callId, error: e instanceof Error ? e.message : String(e) })
  }
}
