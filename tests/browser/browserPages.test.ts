import { EventEmitter } from 'node:events'
import { writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Session } from 'electron'
import { testDir } from '../testTemp'

/** The browser's parts around a tab's page, with the page (its events, its protocol) made up. */
const el = vi.hoisted(() => ({ downloads: '' }))
vi.mock('electron', () => ({ app: { getPath: () => el.downloads, on: vi.fn() }, session: {}, ipcMain: { on: vi.fn(), handle: vi.fn() }, BrowserWindow: class {}, WebContentsView: class {} }))

const { TabCdp } = await import('../../src/main/browser/tabCdp')
const { AgentSession } = await import('../../src/main/browser/agentSession')
const { PageActions } = await import('../../src/main/browser/pageActions')
const { PageLayout } = await import('../../src/main/browser/pageLayout')
const { CheckTabs } = await import('../../src/main/browser/checkTabs')
const { RequestRecorder } = await import('../../src/main/browser/requestRecorder')
const { keepDownloads } = await import('../../src/main/browser/profileSession')
const { restOf } = await import('../../src/main/browser/tab')
type Tab = import('../../src/main/browser/tab').Tab
type BrowserHost = import('../../src/main/browser/tab').BrowserHost

class FakeDebugger extends EventEmitter {
  on_ = false
  sent: string[] = []
  isAttached = () => this.on_
  attach = () => void (this.on_ = true)
  detach = () => void (this.on_ = false)
  sendCommand = async (m: string, p?: { enabled?: boolean }) => (this.sent.push(p?.enabled === undefined ? m : `${m} ${p.enabled}`), {})
}
class FakePage extends EventEmitter {
  debugger = new FakeDebugger()
  gone = false
  throttling = true
  private alive() {
    if (this.gone) throw new TypeError('Object has been destroyed')
  }
  isDestroyed = () => this.gone
  getBackgroundThrottling = () => (this.alive(), this.throttling)
  setBackgroundThrottling = (v: boolean) => (this.alive(), void (this.throttling = v))
  getURL = () => 'https://site.test/'
}
function makeTab(id = 'a') {
  const page = new FakePage()
  const view = { webContents: page, getBounds: () => ({ x: 0, y: 0, width: 800, height: 600 }), setBounds: vi.fn(), setVisible: vi.fn(), setBorderRadius: vi.fn() }
  const tab = { t: { id }, view, dbg: new Set(), seen: 0 } as unknown as Tab
  return { tab, page }
}
const cdp = () => new TabCdp(() => undefined)

describe("the protocol's network events after the page was attached anew", () => {
  it('a holder of the old page does not keep the domain on for the new one', async () => {
    const c = cdp()
    const { tab, page } = makeTab()
    await c.networkOn(tab, 'check')
    // (detached from outside: the owners are cleared, nobody let the network go)
    page.debugger.detach()
    tab.dbg.clear()
    c.use(tab, 'rec')
    await c.networkOn(tab, 'agent')
    c.drop(tab, 'agent')
    expect(page.debugger.sent.at(-1)).toBe('Network.disable')
  })
})

describe("an AI agent's action on a page", () => {
  const host = () => ({ cdp: cdp() }) as unknown as BrowserHost

  it('the page closed during it: ends quietly, asking it says so', async () => {
    const { tab, page } = makeTab()
    const s = await AgentSession.open(host(), tab)
    page.gone = true
    await expect(s.ask({ op: 'read' } as never)).rejects.toThrow(/Вкладка закрылась/)
    await expect(s.close()).resolves.toBeUndefined()
    expect(page.listenerCount('did-start-navigation')).toBe(0)
  })
  it('two at once: the first to end leaves the page to the other, the last puts it back', async () => {
    const h = host()
    const { tab, page } = makeTab()
    const one = await AgentSession.open(h, tab)
    const two = await AgentSession.open(h, tab)
    await one.close()
    expect([page.throttling, tab.dbg.has('agent'), page.debugger.isAttached()]).toEqual([false, true, true])
    await two.close()
    expect([page.throttling, tab.dbg.has('agent'), page.debugger.isAttached()]).toEqual([true, false, false])
    expect(page.debugger.sent).toContain('Emulation.setFocusEmulationEnabled false')
  })
})

describe('a page busy with a script of its own', () => {
  const never = () => new Promise<never>(() => undefined)
  it('a press does not wait for it for ever: gone on, the page put back', async () => {
    vi.useFakeTimers()
    try {
      const { tab, page } = makeTab()
      const s = await AgentSession.open({ cdp: cdp() } as unknown as BrowserHost, tab)
      page.debugger.sendCommand = never
      const done = s.click(1, 1, 'left', 1).then(() => s.close()).then(() => 'done')
      await vi.advanceTimersByTimeAsync(60_000)
      expect(await done).toBe('done')
      expect(page.throttling).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
  it('an action, a script and a shot are refused at once, the reason said', async () => {
    vi.useFakeTimers()
    try {
      const { tab, page } = makeTab()
      const run = vi.fn(never)
      Object.assign(page, { isLoading: () => false, send: vi.fn(), executeJavaScript: run, capturePage: run })
      const actions = new PageActions({ tabs: new Map([['a', tab]]), wake: () => undefined, cdp: cdp() } as never, testDir('shots'))
      const said = Promise.all([actions.eval('1', 'a'), actions.click('x', { tabId: 'a' }), actions.shot('a')].map((p) => p.catch((e: Error) => e.message)))
      await vi.advanceTimersByTimeAsync(6000)
      for (const m of await said) expect(m).toContain('Страница не ответила')
      expect(run).not.toHaveBeenCalled()
      expect(page.debugger.sent).toEqual([])
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('when a tab rests from', () => {
  it('from leaving the screen, not from coming to it; «looked at last» stays as it was', () => {
    vi.useFakeTimers()
    try {
      const { tab } = makeTab()
      const layout = new PageLayout({ tabs: new Map([['a', tab]]) } as unknown as BrowserHost, () => undefined)
      vi.setSystemTime(1000)
      layout.layout([{ id: 'a', x: 0, y: 0, w: 500, h: 500 }])
      vi.setSystemTime(3_600_000)
      layout.layout([])
      expect(tab.seen).toBe(1000)
      expect(restOf(tab).seen).toBe(3_600_000)
      // (hidden already: the rest goes on, not anew)
      vi.setSystemTime(7_200_000)
      layout.layout([])
      expect(restOf(tab).seen).toBe(3_600_000)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe("«Проверка»: the watcher's own contexts", () => {
  it("the next page's context with the same number is the page's: its errors are told", () => {
    const c = cdp()
    const h = { cdp: c, tabs: new Map(), emit: vi.fn() } as unknown as BrowserHost
    const checks = new CheckTabs(testDir('check-tabs-'), h)
    const told = vi.spyOn(checks.check, 'console').mockImplementation(() => undefined as never)
    const { tab, page } = makeTab()
    c.use(tab, 'check')
    const say = (m: string, p: object = {}) => page.debugger.emit('message', {}, m, p, '')
    const error = { type: 'error', executionContextId: 3, args: [{ value: 'сбой' }] }
    return import('../../src/shared/checkPage').then(({ CHECK_WORLD }) => {
      say('Runtime.executionContextCreated', { context: { id: 3, name: CHECK_WORLD } })
      say('Runtime.consoleAPICalled', error)
      expect(told).not.toHaveBeenCalled()
      say('Runtime.executionContextsCleared')
      say('Runtime.consoleAPICalled', error)
      expect(told).toHaveBeenCalledTimes(1)
    })
  })
})

describe('the recording of requests: the answer body coming late', () => {
  const setup = async () => {
    const c = cdp()
    const { tab, page } = makeTab()
    const emit = vi.fn()
    const rec = new RequestRecorder({ cdp: c, tabs: new Map([['a', tab]]), emit } as unknown as BrowserHost)
    rec.set(true)
    const say = (m: string, p: object) => page.debugger.emit('message', {}, m, p, '')
    const start = (requestId: string) => {
      say('Network.requestWillBeSent', { requestId, type: 'Fetch', request: { url: `https://site.test/${requestId}`, method: 'GET', headers: {} } })
      say('Network.responseReceived', { requestId, response: { status: 200, headers: {}, mimeType: 'application/json' } })
    }
    return { rec, page, emit, say, start }
  }
  /** The lines of the list as the window was told them last. */
  const line = (emit: ReturnType<typeof vi.fn>, i = 0) => emit.mock.calls.filter(([ch]) => ch === 'rec').at(-1)![1].items[i]

  it('told after it is kept, and the line in the list differs then — the opened request is read again', async () => {
    const { rec, page, emit, say, start } = await setup()
    let give!: (r: object) => void
    page.debugger.sendCommand = ((m: string) => (m === 'Network.getResponseBody' ? new Promise((r) => (give = r)) : Promise.resolve({}))) as never
    start('1')
    say('Network.loadingFinished', { requestId: '1', encodedDataLength: 10 })
    await vi.waitFor(() => expect(line(emit)).toMatchObject({ status: 200 }))
    const before = JSON.stringify(line(emit))
    const told = emit.mock.calls.length
    give({ body: '{"a":1}', base64Encoded: false })
    await vi.waitFor(() => expect(emit.mock.calls.length).toBe(told + 1))
    expect(JSON.stringify(line(emit))).not.toBe(before)
    expect(line(emit)).toMatchObject({ size: 10, ms: expect.any(Number) })
    expect(rec.full(['a:1'])[0].resBody).toBe('{"a":1}')
  })
  it('many at once — one event; no body to be had — the end is told all the same', async () => {
    const { page, emit, say, start } = await setup()
    page.debugger.sendCommand = (async (m: string) => {
      if (m === 'Network.getResponseBody') throw new Error('No resource with given identifier found')
      return {}
    }) as never
    for (let i = 0; i < 50; i++) start(String(i))
    for (let i = 0; i < 49; i++) say('Network.loadingFinished', { requestId: String(i), encodedDataLength: 1 })
    say('Network.loadingFailed', { requestId: '49', errorText: 'net::ERR_FAILED' })
    await vi.waitFor(() => expect(line(emit, 49)?.error).toBe('net::ERR_FAILED'))
    expect(line(emit, 0)).toMatchObject({ size: 1 })
    expect(emit.mock.calls.filter(([ch]) => ch === 'rec')).toHaveLength(1)
  })
})

describe('downloads at the same time', () => {
  beforeEach(() => void (el.downloads = testDir('downloads-')))
  const start = (ses: EventEmitter, name: string) => {
    const item = Object.assign(new EventEmitter(), { path: '', getFilename: () => name, setSavePath: (p: string) => void (item.path = p) })
    ses.emit('will-download', {}, item)
    return item
  }
  it('of one name — each a file of its own, before any is on the disk', () => {
    const ses = new EventEmitter()
    keepDownloads(ses as unknown as Session, () => undefined)
    expect(['a.txt', 'a.txt', 'A.txt'].map((n) => basename(start(ses, n).path))).toEqual(['a.txt', 'a (1).txt', 'A (2).txt'])
  })
  it('the name free again when one failed; taken by a file on the disk', () => {
    const ses = new EventEmitter()
    keepDownloads(ses as unknown as Session, () => undefined)
    start(ses, 'a.txt').emit('done', {}, 'interrupted')
    expect(basename(start(ses, 'a.txt').path)).toBe('a.txt')
    writeFileSync(join(el.downloads, 'b.txt'), '')
    expect(basename(start(ses, 'b.txt').path)).toBe('b (1).txt')
  })
})
