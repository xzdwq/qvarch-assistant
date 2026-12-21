import { BrowserWindow, type WebContents } from 'electron'
import { BROWSER_PARTITION } from '../../shared/browser/constants'
import { NETWORK_PRESETS, networkConditions } from '../../shared/browser/networkThrottle'
import { mobileUa, perfDevice, PERF_SETTLE_MS, PERF_TIMEOUT_MS, type PerfDeviceId, type PerfNetworkId, type PerfPage, type PerfResource, type PerfRun } from '../../shared/browser/perf/perfModel'
import { PERF_AT_END_SCRIPT, PERF_PAGE_SCRIPT } from '../../shared/browser/perf/perfPageScript'

type Ask = { url: string; device: PerfDeviceId; network: PerfNetworkId; settleMs?: number; scroll?: boolean }
type Req = { url: string; type: string; t0: number; mime?: string; status?: number; got: number; cache?: string }
/** The page's own in-memory addresses (data:, blob:): nothing goes over the network. */
const INNER_URL = /^(data|blob):/i
/** A response header by its name, whatever its case. */
const headerOf = (h: Record<string, string> | undefined, name: string) => Object.entries(h ?? {}).find(([k]) => k.toLowerCase() === name)?.[1]
type Cdp = Record<string, unknown> & { requestId?: string; timestamp?: number }

/**
 * A page's load measured apart from the screen: a window never shown, of the browser's profile (its sign-ins), the
 * device and the network set over the DevTools protocol before the address, the cache off (as a first visit). Every
 * request is counted by the protocol (bytes that came, time); after the load the page is watched a while, then asked
 * what it shows (perfPageScript). The person's tabs are never touched; the window goes when done.
 */
export async function probePerf(ask: Ask): Promise<PerfRun> {
  const device = perfDevice(ask.device)
  const settleMs = Math.min(PERF_SETTLE_MS.max, Math.max(0, ask.settleMs ?? PERF_SETTLE_MS.def))
  const run: PerfRun = { url: ask.url, device: device.id, network: ask.network, settleMs, ...(ask.scroll ? { scroll: true } : {}), resources: [] }
  const win = new BrowserWindow({ show: false, width: device.w, height: device.h, webPreferences: { offscreen: true, partition: BROWSER_PARTITION, backgroundThrottling: false, sandbox: true, contextIsolation: true } })
  const wc = win.webContents
  wc.setWindowOpenHandler(() => ({ action: 'deny' }))
  wc.setAudioMuted(true)
  const open = new Map<string, Req>()
  /** A request ended: its bytes — the protocol's total, else what came so far (cut, still going). */
  const done = (id: string | undefined, bytes: number | undefined, at: number | undefined, end: Pick<PerfResource, 'failed' | 'canceled' | 'unfinished'> = {}) => {
    const r = id ? open.get(id) : undefined
    if (!r || !id) return
    open.delete(id)
    run.resources.push({ url: r.url, type: r.type, mime: r.mime, status: r.status, bytes: bytes ?? r.got, ms: Math.max(0, Math.round(((at ?? r.t0) - r.t0) * 1000)), ...end, ...(r.cache ? { cache: r.cache } : {}) })
  }
  /** Each protocol event's part in the count. */
  const ON: Record<string, (p: Cdp) => void> = {
    'Network.requestWillBeSent': (p) => {
      const req = p.request as { url?: string } | undefined
      if (p.requestId && req?.url && !INNER_URL.test(req.url)) open.set(p.requestId, { url: req.url, type: String(p.type ?? 'Other'), t0: p.timestamp ?? 0, got: 0 })
    },
    'Network.dataReceived': (p) => {
      const r = p.requestId ? open.get(p.requestId) : undefined
      if (r) r.got += Number(p.encodedDataLength ?? 0)
    },
    'Network.responseReceived': (p) => {
      const r = p.requestId ? open.get(p.requestId) : undefined
      const res = p.response as { mimeType?: string; status?: number; headers?: Record<string, string> } | undefined
      if (r && res) Object.assign(r, { mime: res.mimeType, status: res.status, type: String(p.type ?? r.type), cache: headerOf(res.headers, 'cache-control') })
    },
    'Network.loadingFinished': (p) => done(p.requestId, Number(p.encodedDataLength ?? 0), p.timestamp),
    'Network.loadingFailed': (p) => done(p.requestId, undefined, p.timestamp, p.canceled ? { canceled: true } : { failed: String(p.errorText ?? 'ошибка') }),
  }
  const dbg = wc.debugger
  dbg.on('message', (_e, method, params: Cdp) => ON[method]?.(params))
  const timer = new Promise<never>((_, fail) => setTimeout(() => fail(new Error(`страница не загрузилась за ${PERF_TIMEOUT_MS / 1000} с`)), PERF_TIMEOUT_MS))
  try {
    await Promise.race([measure(wc, ask, run, settleMs), timer])
  } catch (e) {
    run.error = e instanceof Error ? e.message : String(e)
  } finally {
    // (requests still going — a video streaming: counted by what came so far, said as such)
    for (const id of [...open.keys()]) done(id, undefined, undefined, { unfinished: true })
    if (!win.isDestroyed()) win.destroy()
  }
  return run
}

async function measure(wc: WebContents, ask: Ask, run: PerfRun, settleMs: number): Promise<void> {
  const device = perfDevice(ask.device)
  const dbg = wc.debugger
  // (a window never loaded has no page process yet: the protocol's commands would wait for it forever)
  await wc.loadURL('about:blank')
  dbg.attach('1.3')
  await dbg.sendCommand('Network.enable')
  await dbg.sendCommand('Network.setCacheDisabled', { cacheDisabled: true })
  await dbg.sendCommand('Network.emulateNetworkConditions', networkConditions(NETWORK_PRESETS.find((p) => p.id === ask.network)?.profile))
  await dbg.sendCommand('Emulation.setDeviceMetricsOverride', { width: device.w, height: device.h, deviceScaleFactor: device.dpr, mobile: device.mobile })
  if (device.mobile) {
    await dbg.sendCommand('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    await dbg.sendCommand('Emulation.setUserAgentOverride', { userAgent: mobileUa(wc.getUserAgent()) })
  }
  // (a page that fails to load still tells what it got: its requests are counted, the error said)
  await wc.loadURL(ask.url).catch((e: unknown) => void (run.error = e instanceof Error ? e.message : String(e)))
  // (scrolled — what waits for scrolling loads meanwhile; else the page just watched)
  const t = Date.now()
  if (ask.scroll) await wheelToEnd(wc, device, t + settleMs)
  await sleep(Math.max(0, settleMs - (Date.now() - t)))
  run.page = (await wc.executeJavaScript(PERF_PAGE_SCRIPT, true).catch(() => undefined)) as PerfPage | undefined
}

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms))
/** One turn of the wheel: most of a screen; the pause after it — for what it starts to load. */
const WHEEL = { share: 0.9, pauseMs: 250 } as const

/**
 * The page scrolled to its end as a person does — the mouse moved over it, then its wheel (input given to the page over
 * the protocol: no window focused, nothing typed into the screen). Scripts kept until the person acts (lazy pictures,
 * delayed scripts) start as they would.
 */
async function wheelToEnd(wc: WebContents, device: ReturnType<typeof perfDevice>, until: number): Promise<void> {
  const dbg = wc.debugger
  const at = { x: Math.round(device.w / 2), y: Math.round(device.h / 2) }
  try {
    await dbg.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at })
    while (Date.now() < until && !(await wc.executeJavaScript(PERF_AT_END_SCRIPT, true))) {
      await dbg.sendCommand('Input.dispatchMouseEvent', { type: 'mouseWheel', ...at, deltaX: 0, deltaY: Math.round(device.h * WHEEL.share) })
      await sleep(WHEEL.pauseMs)
    }
  } catch {
    // the page went meanwhile: what came is counted
  }
}
