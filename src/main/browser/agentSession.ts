import type { WebContents } from 'electron'
import type { KeyPress } from '../../shared/browser/inputKeys'
import type { PageAgentAnswer, PageAgentAnswers, PageAgentCmd, PageAgentOp } from '../../shared/browser/pageAgent'
import { toPage } from '../ipc/browserPageIpc'
import { PageAsk } from './pageAsk'
import type { BrowserHost, Tab } from './tab'

/** An AI agent's commands to pages and their answers (a page that does not answer in 5 s is busy or gone). */
export const agentAsk = new PageAsk<PageAgentCmd>((wc, id, cmd) => toPage(wc, 'agentCmd', id, cmd), 5000)

/** A page never shown has no size (0×0): it is laid out as a usual screen, unseen. */
const UNSEEN_VIEW = { width: 1280, height: 800 }
/** A request going this long is not waited for: a long poll, a stream, a beacon. */
const LONG_REQUEST_MS = 3000
/** The network quiet this long — the page's requests for the action are done. */
const NET_QUIET_MS = 400
/** The requests a page's answer comes by (scripts, pictures, fonts are not waited for). */
const WAITED_TYPES: ReadonlySet<string> = new Set(['XHR', 'Fetch', 'Document'])

export const MOUSE_BUTTONS = ['left', 'right', 'middle'] as const
export type MouseButton = (typeof MOUSE_BUTTONS)[number]
const BUTTON_BITS: Record<MouseButton, number> = { left: 1, right: 2, middle: 4 }
/** Electron's own names of the keys that differ (its input is the fallback when the page's DevTools hold the protocol). */
const ELECTRON_KEYS: Record<string, string> = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', ' ': 'Space' }
const MODIFIER_BITS: ReadonlyArray<[number, 'alt' | 'control' | 'meta' | 'shift']> = [[1, 'alt'], [2, 'control'], [4, 'meta'], [8, 'shift']]

/** The protocol's answer waited for this long: a page busy with its script gives none, the action would stand with it. */
const COMMAND_MS = 10_000
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** A page never shown gets a screen's size (unseen: it stays hidden) — so its elements have places to be pressed at. */
export function sizedForAgent(tab: Tab): void {
  const b = tab.view.getBounds()
  if (b.width < 2 || b.height < 2) tab.view.setBounds({ x: 0, y: 0, ...UNSEEN_VIEW })
}

/** A command to a tab's page answered (none in time — `null`; what went wrong there — thrown with the page's words). */
export async function askPage<O extends PageAgentOp>(wc: WebContents, cmd: Extract<PageAgentCmd, { op: O }>, ms?: number): Promise<PageAgentAnswers[O]> {
  const a = await agentAsk.ask<PageAgentAnswer<O>>(wc, cmd, ms)
  if (a === null) throw new Error('Страница не ответила (занята, ещё грузится или сменилась) — повтори или подожди (page_wait)')
  if (typeof a === 'object' && 'error' in a) throw new Error(String(a.error))
  return a
}

/**
 * One action of an AI agent on a tab's page, done as a person's: the mouse and the keys by the DevTools protocol (the
 * page's DevTools holding it — Electron's own input), the page told it has the focus (a hidden tab has none: no focus
 * event otherwise), its timers not slowed down, its requests watched — to know when it settled. Closed after the
 * action: all of it put back.
 */
export class AgentSession {
  /** The actions going on in each page (several at once share the protocol and the throttling: the last one puts them back). */
  private static readonly going = new WeakMap<WebContents, { count: number; throttling: boolean }>()
  /** The page acted in — this very one, whatever becomes of its tab meanwhile (closed, its page made anew). */
  readonly wc: WebContents
  private dbg?: Electron.Debugger
  private inflight = new Map<string, number>()
  private netAt = Date.now()
  private stopNet?: () => void
  /** The page went to another document meanwhile (a link followed, a form sent). */
  navigated = false
  private readonly onNav = (d: { isMainFrame: boolean; isSameDocument: boolean }) => {
    if (d.isMainFrame && !d.isSameDocument) this.navigated = true
  }

  private constructor(
    private readonly host: BrowserHost,
    readonly tab: Tab,
  ) {
    this.wc = tab.view.webContents
    const going = AgentSession.going.get(this.wc) ?? { count: 0, throttling: this.wc.getBackgroundThrottling() }
    going.count++
    AgentSession.going.set(this.wc, going)
  }

  static async open(host: BrowserHost, tab: Tab): Promise<AgentSession> {
    const s = new AgentSession(host, tab)
    await s.start()
    return s
  }
  private async start(): Promise<void> {
    sizedForAgent(this.tab)
    this.wc.setBackgroundThrottling(false)
    this.wc.on('did-start-navigation', this.onNav)
    try {
      this.dbg = this.host.cdp.use(this.tab, 'agent')
      await this.send('Emulation.setFocusEmulationEnabled', { enabled: true })
      this.stopNet = this.host.cdp.listen('agent', (t, method, p) => t === this.tab && this.onNet(method, p))
      await this.host.cdp.networkOn(this.tab, 'agent')
    } catch {
      // the page's DevTools hold the protocol: Electron's input, the page's own quiet only
      if (this.pageThere() && this.tab.dbg.has('agent') && this.goingHere() === 1) this.host.cdp.drop(this.tab, 'agent')
      this.stopNet?.()
      this.stopNet = undefined
      this.dbg = undefined
    }
  }
  /** Its page is there and still its tab's. */
  private pageThere(): boolean {
    return !this.wc.isDestroyed() && !this.tab.asleep && this.tab.view.webContents === this.wc
  }
  private goingHere(): number {
    return AgentSession.going.get(this.wc)?.count ?? 0
  }
  async close(): Promise<void> {
    // (the listeners first: they go however the page is — it may have been closed meanwhile)
    this.stopNet?.()
    this.wc.off('did-start-navigation', this.onNav)
    const going = AgentSession.going.get(this.wc)
    if (going) going.count--
    // (another action goes on in the page: what they share is put back by the last one)
    if (this.goingHere() || !this.pageThere()) return
    if (this.dbg) await this.send('Emulation.setFocusEmulationEnabled', { enabled: false }).catch(() => undefined)
    // (begun or gone while the page answered)
    if (this.goingHere() || !this.pageThere()) return
    AgentSession.going.delete(this.wc)
    if (this.tab.dbg.has('agent')) this.host.cdp.drop(this.tab, 'agent')
    if (going) this.wc.setBackgroundThrottling(going.throttling)
  }

  /** The page's requests the answer may come by: started — going, finished or failed — done. */
  private onNet(method: string, p: Record<string, any>): void {
    switch (method) {
      case 'Network.requestWillBeSent':
        if (WAITED_TYPES.has(String(p.type))) this.inflight.set(String(p.requestId), Date.now())
        return
      case 'Network.loadingFinished':
      case 'Network.loadingFailed':
        if (this.inflight.delete(String(p.requestId))) this.netAt = Date.now()
    }
  }
  /** The action starts now: the network's quiet is counted from here. */
  acted(): void {
    this.netAt = Date.now()
  }
  /** Until the page's requests are done (the long ones aside) and quiet a moment, at most `maxMs`: how many still go. */
  async networkQuiet(maxMs: number): Promise<number> {
    if (!this.dbg) return 0
    const young = () => [...this.inflight.values()].filter((t) => Date.now() - t < LONG_REQUEST_MS).length
    const until = Date.now() + maxMs
    while (Date.now() < until) {
      if (!young() && Date.now() - this.netAt >= NET_QUIET_MS) return 0
      await sleep(50)
    }
    return young()
  }

  ask<O extends PageAgentOp>(cmd: Extract<PageAgentCmd, { op: O }>, ms?: number): Promise<PageAgentAnswers[O]> {
    if (this.wc.isDestroyed()) return Promise.reject(new Error('Вкладка закрылась во время действия — список: browser_tabs'))
    return askPage(this.wc, cmd, ms)
  }

  /** A command of the protocol; no answer in time — gone on without it (the input is in the page's queue all the same). */
  private async send(method: string, params: Record<string, unknown>): Promise<unknown> {
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<void>((done) => {
      timer = setTimeout(() => done(), COMMAND_MS)
    })
    try {
      return await Promise.race([this.dbg!.sendCommand(method, params), late])
    } finally {
      clearTimeout(timer)
    }
  }
  private mouse(type: string, x: number, y: number, extra: Record<string, unknown> = {}): Promise<unknown> {
    return this.send('Input.dispatchMouseEvent', { type, x, y, ...extra })
  }
  /** The pointer moved to a point of the viewport (CSS px) — what is under it is hovered. */
  async move(x: number, y: number): Promise<void> {
    if (this.dbg) await this.mouse('mouseMoved', x, y, { button: 'none' })
    else this.wc.sendInputEvent({ type: 'mouseMove', ...this.dip(x, y) })
  }
  /** A press there: moved to, pressed and let go (`count` — a double click: two). */
  async click(x: number, y: number, button: MouseButton, count: number): Promise<void> {
    await this.move(x, y)
    for (let n = 1; n <= count; n++) {
      if (this.dbg) {
        await this.mouse('mousePressed', x, y, { button, buttons: BUTTON_BITS[button], clickCount: n })
        await this.mouse('mouseReleased', x, y, { button, buttons: 0, clickCount: n })
      } else {
        this.wc.sendInputEvent({ type: 'mouseDown', ...this.dip(x, y), button, clickCount: n })
        this.wc.sendInputEvent({ type: 'mouseUp', ...this.dip(x, y), button, clickCount: n })
      }
    }
  }
  /** A key (with its modifiers) pressed and let go, typing its text if it has one. */
  async key(k: KeyPress): Promise<void> {
    if (this.dbg) {
      const base = { key: k.key, code: k.code, windowsVirtualKeyCode: k.keyCode, nativeVirtualKeyCode: k.keyCode, modifiers: k.modifiers }
      await this.send('Input.dispatchKeyEvent', { type: k.text ? 'keyDown' : 'rawKeyDown', ...base, ...(k.text ? { text: k.text, unmodifiedText: k.text } : {}) })
      await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
      return
    }
    const keyCode = ELECTRON_KEYS[k.key] ?? k.key
    const modifiers = MODIFIER_BITS.filter(([bit]) => k.modifiers & bit).map(([, name]) => name)
    this.wc.sendInputEvent({ type: 'keyDown', keyCode, modifiers })
    if (k.text) this.wc.sendInputEvent({ type: 'char', keyCode: k.text, modifiers })
    this.wc.sendInputEvent({ type: 'keyUp', keyCode, modifiers })
  }
  /** Text put where the focus is, as typed (the field's own handlers told). */
  insertText(text: string): Promise<void> {
    return this.wc.insertText(text)
  }
  /** The page as a picture by the protocol (it draws a hidden page too); none — the protocol is not ours. */
  async screenshot(): Promise<Buffer | undefined> {
    if (!this.dbg) return undefined
    const r = (await this.send('Page.captureScreenshot', { format: 'png' })) as { data?: string } | undefined
    return r?.data ? Buffer.from(r.data, 'base64') : undefined
  }
  /** CSS px of the viewport → Electron's input points (the page's zoom applied). */
  private dip(x: number, y: number): { x: number; y: number } {
    const z = this.wc.getZoomFactor() || 1
    return { x: Math.round(x * z), y: Math.round(y * z) }
  }
}
