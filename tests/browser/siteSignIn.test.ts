import { EventEmitter } from 'node:events'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Session, WebContents } from 'electron'

/** The question's windows made: each answered by the test. */
const el = vi.hoisted(() => ({ handlers: [] as Array<(...a: any[]) => void>, windows: [] as Array<{ answer(l: { user: string; pass: string } | null): void }>, visible: true }))
vi.mock('electron', () => ({
  app: { on: (_e: string, f: (...a: any[]) => void) => el.handlers.push(f) },
  BrowserWindow: class {
    static fromWebContents = () => ({ isVisible: () => el.visible })
    private closed?: () => void
    private gone = false
    webContents: { executeJavaScript: () => Promise<unknown> }
    constructor() {
      let answer!: (l: unknown) => void
      const asked = new Promise((r) => (answer = r))
      this.webContents = { executeJavaScript: () => asked }
      el.windows.push({ answer })
    }
    setMenu() {}
    loadURL = async () => undefined
    once(_e: string, f: () => void) {
      this.closed = f
    }
    isDestroyed = () => this.gone
    close() {
      this.gone = true
      this.closed?.()
    }
  },
}))
const { allowSignIn, askSignInOutsideTabs } = await import('../../src/main/browser/siteSignIn')

const ses = {} as Session
const page = (id = 1) => Object.assign(new EventEmitter(), { id, session: ses, isDestroyed: () => false }) as unknown as WebContents & EventEmitter
/** A site asks: whether the app took the question, and what it answered. */
function ask(wc: WebContents, info: object = {}) {
  const e = { preventDefault: vi.fn() }
  const cb = vi.fn()
  el.handlers.at(-1)!(e, wc, {}, { isProxy: false, host: 'portal.site.test', port: 443, realm: '', ...info }, cb)
  return { taken: () => e.preventDefault.mock.calls.length > 0, cb }
}

beforeEach(() => {
  el.windows.length = 0
  el.visible = true
  askSignInOutsideTabs(ses, (wc) => wc.id === 99)
})

describe('a site asking to sign in where there is no tab', () => {
  it('asked once for all the requests of the page; the answer goes to each', async () => {
    const wc = page()
    const all = [ask(wc), ask(wc), ask(wc)]
    expect(all.every((a) => a.taken())).toBe(true)
    expect(el.windows).toHaveLength(1)
    el.windows[0].answer({ user: 'DOMAIN\\user', pass: 'p' })
    await vi.waitFor(() => expect(all[2].cb).toHaveBeenCalled())
    for (const a of all) expect(a.cb).toHaveBeenCalledWith('DOMAIN\\user', 'p')
    // (a wrong password: the site asks again — asked again)
    expect(ask(wc).taken()).toBe(true)
    expect(el.windows).toHaveLength(2)
  })
  it('refused: not asked again till the page is opened anew', async () => {
    const wc = page()
    const first = ask(wc)
    el.windows[0].answer(null)
    await vi.waitFor(() => expect(first.cb).toHaveBeenCalledWith())
    expect(ask(wc).taken()).toBe(false)
    wc.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false })
    expect(ask(wc).taken()).toBe(true)
  })
  it("a tab's page, another session's, a proxy, a page not on the screen: not this window's question", () => {
    expect(ask(page(99)).taken()).toBe(false)
    expect(ask(Object.assign(page(), { session: {} as Session })).taken()).toBe(false)
    expect(ask(page(), { isProxy: true }).taken()).toBe(false)
    el.visible = false
    expect(ask(page()).taken()).toBe(false)
    expect(el.windows).toHaveLength(0)
  })
})

describe('the Windows sign-in as the settings say', () => {
  const made = () => ({ allowNTLMCredentialsForDomains: vi.fn(), closeAllConnections: vi.fn(async () => undefined) })
  it('no domain — nobody; a domain taken out — its connections closed', () => {
    const s = made()
    allowSignIn(s as unknown as Session, '')
    expect(s.allowNTLMCredentialsForDomains).toHaveBeenLastCalledWith('nobody.invalid')
    allowSignIn(s as unknown as Session, '*.company.ru, a.ru', '')
    expect(s.allowNTLMCredentialsForDomains).toHaveBeenLastCalledWith('*.company.ru,a.ru')
    expect(s.closeAllConnections).not.toHaveBeenCalled()
    allowSignIn(s as unknown as Session, 'a.ru', '*.company.ru, a.ru')
    expect(s.closeAllConnections).toHaveBeenCalledTimes(1)
  })
})
