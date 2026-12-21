import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { WebContents } from 'electron'
import type { BrowserTab } from '../../shared/browser/tabs'
import { AGENT_NAV, type NavAction } from '../../shared/browser/constants'
import { parseLocator } from '../../shared/browser/locator'
import { clipText } from '../../shared/agent/clip'
import type { Browser } from '../browser'
import type { Tab } from './tab'
import { pageActScript } from './pageFind'

/** What a page answers an action with. */
type ActOut = { ok: string } | { error: string }
const NAV: Record<string, NavAction> = AGENT_NAV
/** How long a page is waited for at most. */
const LOAD_WAIT_MS = 15_000
/** How many of the agent's shots are kept on disk. */
const SHOTS_KEPT = 50

/**
 * A page's load ended: stopped loading (done or failed), its contents gone, or — `inPage` — moved within itself (an
 * anchor, history API: no load at all); at most `LOAD_WAIT_MS`. Every listener is taken off however it ends.
 */
function loadEnd(wc: WebContents, inPage: boolean): Promise<void> {
  return new Promise<void>((done) => {
    if (wc.isDestroyed()) return done()
    const finish = (): void => {
      clearTimeout(timer)
      wc.off('did-stop-loading', finish)
      wc.off('destroyed', finish)
      wc.off('did-navigate-in-page', movedInPage)
      done()
    }
    const movedInPage = (_e: unknown, _url: string, isMainFrame: boolean): void => {
      if (isMainFrame) finish()
    }
    const timer = setTimeout(finish, LOAD_WAIT_MS)
    wc.on('did-stop-loading', finish)
    wc.on('destroyed', finish)
    if (inPage) wc.on('did-navigate-in-page', movedInPage)
  })
}

/**
 * An agent's hands in the built-in browser: the tabs, a tab taken somewhere, its page read, clicked, typed in, shot,
 * a script run on it. A tab by its id, else the one the person looked at last. Nothing is brought to the front: the
 * page acts in its own tab, the window stays where it is.
 */
export class PageActions {
  constructor(
    private readonly browser: Browser,
    /** Where the shots are kept. */
    private readonly shotsDir: string,
  ) {}

  tabs(): BrowserTab[] {
    return this.browser.list()
  }
  /** The address of the tab asked for, else of the one seen last (nothing woken: only its address is read). */
  urlOf(tabId?: string): string {
    const t = tabId ? this.browser.tabs.get(tabId) : [...this.browser.tabs.values()].sort((a, b) => b.seen - a.seen)[0]
    if (!t) throw new Error(tabId ? `Нет вкладки ${tabId} — список: browser_tabs` : 'Во встроенном браузере нет вкладок — укажи url')
    return t.t.url
  }
  /** The tab asked for (awake), else the one seen last. */
  private tab(id?: string): Tab {
    const t = id ? this.browser.tabs.get(id) : [...this.browser.tabs.values()].sort((a, b) => b.seen - a.seen)[0]
    if (!t) throw new Error(id ? `Нет вкладки ${id} — список: browser_tabs` : 'Во встроенном браузере нет вкладок — открой адрес (browser_go)')
    this.browser.wake(t)
    return t
  }
  /** Its page settled (loads done), up to a few seconds. */
  private async settled(t: Tab): Promise<void> {
    const wc = t.view.webContents
    if (wc.isLoading()) await loadEnd(wc, false)
  }
  /**
   * A navigation just asked for waited for: the page loaded (or failed), or moved within itself; then settled. The
   * listeners are put on in the same tick as the navigation is asked — its events come later, none is missed.
   */
  private async navigated(t: Tab, wc: WebContents): Promise<void> {
    await loadEnd(wc, true)
    // (its view made anew meanwhile — a page restarted: that one waited for too)
    await this.settled(t)
  }
  private async act(t: Tab, locator: string, act: 'click' | 'focus'): Promise<string> {
    await this.settled(t)
    const out = (await t.view.webContents.executeJavaScript(pageActScript(parseLocator(locator), act), true)) as ActOut
    if ('error' in out) throw new Error(out.error)
    return out.ok
  }

  /** A tab taken to an address (none given — a new tab), or back / forward / reloaded (with its cache or without). */
  async go(target: string, tabId?: string): Promise<BrowserTab> {
    const nav = NAV[target]
    if (nav) {
      const t = this.tab(tabId)
      const h = t.view.webContents.navigationHistory
      // (no page to go back / forward to: nothing happens, nothing to wait for)
      const can: Partial<Record<NavAction, boolean>> = { back: h.canGoBack(), fwd: h.canGoForward() }
      const moves = can[nav] ?? true
      this.browser.nav(t.t.id, nav)
      if (moves) await this.navigated(t, t.view.webContents)
      return t.t
    }
    if (!/^https?:\/\//i.test(target)) throw new Error('Только http(s) адреса')
    if (tabId) {
      const t = this.tab(tabId)
      this.browser.go(t.t.id, target)
      await this.navigated(t, t.view.webContents)
      return t.t
    }
    const known = new Set(this.browser.tabs.keys())
    const t = this.browser.tabs.get(this.browser.create(target).id)!
    // (the site already open in the background is shown as it is: no navigation started)
    if (known.has(t.t.id)) await this.settled(t)
    else await this.navigated(t, t.view.webContents)
    return t.t
  }
  /** The page's visible text, a part from `offset`. */
  async text(tabId?: string, offset = 0): Promise<string> {
    const t = this.tab(tabId)
    await this.settled(t)
    const wc = t.view.webContents
    const body = String(await wc.executeJavaScript('document.body ? document.body.innerText : ""', true))
    return `Страница: ${wc.getTitle()} — ${wc.getURL()}\n\n${clipText(body, offset)}`
  }
  async click(locator: string, tabId?: string): Promise<string> {
    return `Нажато: ${await this.act(this.tab(tabId), locator, 'click')}`
  }
  /** A field typed in (what was in it replaced), Enter pressed after it when asked. */
  async type(locator: string, text: string, submit: boolean, tabId?: string): Promise<string> {
    const t = this.tab(tabId)
    const what = await this.act(t, locator, 'focus')
    const wc = t.view.webContents
    await wc.insertText(text)
    if (submit) for (const type of ['keyDown', 'char', 'keyUp'] as const) wc.sendInputEvent({ type, keyCode: type === 'char' ? '\r' : 'Enter' })
    return `Введено в ${what}${submit ? ' и нажат Enter' : ''}`
  }
  /** The page as a picture, kept in a file: its path. */
  async shot(tabId?: string): Promise<string> {
    const t = this.tab(tabId)
    await this.settled(t)
    const img = await t.view.webContents.capturePage()
    if (img.isEmpty()) throw new Error('Страница не нарисована (вкладка не показывалась) — открой её в разделе «Браузер» (app_open)')
    await mkdir(this.shotsDir, { recursive: true })
    const file = join(this.shotsDir, `shot-${Date.now()}.png`)
    await writeFile(file, img.toPNG())
    await this.dropOldShots()
    return file
  }
  /** Only the latest shots kept (a turn reads its own right after taking it; old ones are of no use). */
  private async dropOldShots(): Promise<void> {
    const names = (await readdir(this.shotsDir).catch(() => [] as string[])).filter((n) => /^shot-\d+\.png$/.test(n))
    if (names.length <= SHOTS_KEPT) return
    // (named by the time taken: by number — oldest first)
    const old = names.sort((a, b) => parseInt(a.slice(5)) - parseInt(b.slice(5))).slice(0, names.length - SHOTS_KEPT)
    await Promise.all(old.map((n) => rm(join(this.shotsDir, n), { force: true }).catch(() => undefined)))
  }
  /** A script run on the page: what it returned (as JSON). */
  async eval(js: string, tabId?: string): Promise<string> {
    const t = this.tab(tabId)
    await this.settled(t)
    const v: unknown = await t.view.webContents.executeJavaScript(`(async () => { ${js} })()`, true)
    return v === undefined ? 'Выполнено (ничего не вернуло)' : clipText(typeof v === 'string' ? v : JSON.stringify(v, null, 1))
  }
}
