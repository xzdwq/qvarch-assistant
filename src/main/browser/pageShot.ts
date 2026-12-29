import type { Debugger } from 'electron'
import { SHOT_PAGE, type ShotScroll } from '../../shared/browser/shot/shotPage'
import { planShot, SHOT_MAX_SIDE, type PageShot, type ShotArea } from '../../shared/browser/shot/shotPlan'
import { deviceMetrics, type DeviceEmulation } from './deviceEmulation'
import type { PageRulers } from './pageTools'
import type { BrowserHost, Tab } from './tab'

/** The world the picture's own scripts run in (the site's are not touched). */
const SHOT_WORLD = 1208
/** How long a page may take to answer, to be drawn, ms (a page that hangs gives no picture). */
const PAGE_MS = 15_000
const DRAWN_MS = 500
/** How many times the screen is made taller for a block that grows with it. */
const GROW_TRIES = 3

/** A page's size as the protocol tells it (CSS px; `zoom` — the page's own, `scale` — a phone's fitting). */
interface PageMetrics {
  cssContentSize: { width: number; height: number }
  cssVisualViewport: { clientWidth: number; clientHeight: number; zoom?: number; scale: number }
}

async function within<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, no) => (timer = setTimeout(() => no(new Error(what)), ms)))
  return Promise.race([p, late]).finally(() => clearTimeout(timer))
}

/**
 * «Снимок страницы»: a tab's page as a picture — what is on the screen, or the whole of it. The whole page is taken
 * from its top in pieces, past the screen's edge (its layout stays as it is, a fixed header is there once); when a
 * block inside the page is what scrolls, the page's screen is made taller for the moment, so that the block shows all
 * it has. The rulers are not in it; the scroll, the size and the device mode are put back whatever happened.
 */
export class PageShots {
  private taking = new WeakSet<Tab>()

  constructor(
    private host: BrowserHost,
    private rulers: PageRulers,
    private devices: DeviceEmulation,
  ) {}

  async take(t: Tab, area: ShotArea): Promise<PageShot> {
    if (this.taking.has(t)) throw new Error('снимок этой страницы уже делается')
    this.taking.add(t)
    const wc = t.view.webContents
    const head = { url: wc.getURL() || t.t.url, title: wc.getTitle() }
    this.rulers.hideFor(t, true)
    try {
      await within(this.inPage(t, SHOT_PAGE.drawn), DRAWN_MS, '').catch(() => undefined)
      const TAKE: Record<ShotArea, () => Promise<Omit<PageShot, 'url' | 'title'>>> = { view: () => this.view(t), page: () => this.whole(t) }
      return { ...head, ...(await TAKE[area]()) }
    } finally {
      this.taking.delete(t)
      if (!wc.isDestroyed()) this.rulers.hideFor(t, false)
    }
  }

  /** What is on the screen now (a device's screen — at its own density, not as it is fitted into the pane). */
  private async view(t: Tab): Promise<Omit<PageShot, 'url' | 'title'>> {
    const png = await this.withProtocol(t, (d) => this.capture(d, {})).catch(async () => (await t.view.webContents.capturePage()).toPNG())
    if (!png.length) throw new Error('страница не нарисована')
    return { parts: [{ png, y: 0 }], scale: await this.density(t), cut: false }
  }

  private whole(t: Tab): Promise<Omit<PageShot, 'url' | 'title'>> {
    return this.withProtocol(t, async (d) => {
      let grown = false
      try {
        const scroll = (await within(this.inPage(t, SHOT_PAGE.start), PAGE_MS, 'страница не отвечает')) as ShotScroll
        let left = 0
        // (a scenario running there keeps the size it set)
        if (scroll.inner && !t.dbg.has('run')) {
          grown = true
          left = await this.growScreen(t, d, scroll.hidden)
        }
        const m = await this.metrics(d)
        const k = this.layoutPx(m)
        const plan = planShot({ w: m.cssContentSize.width * k, h: m.cssContentSize.height * k }, await this.density(t))
        // (the protocol's scale is over the screen's density)
        const density = await this.density(t)
        const parts: PageShot['parts'] = []
        for (const p of plan.pieces) {
          const png = await this.capture(d, { captureBeyondViewport: true, clip: { x: 0, y: p.y, width: plan.width, height: p.h, scale: plan.scale / density } })
          parts.push({ png, y: Math.round(p.y * plan.scale) })
        }
        return { parts, scale: plan.scale, cut: plan.cut || left > 1 }
      } finally {
        if (grown) await this.sizeBack(t, d)
        await within(this.inPage(t, SHOT_PAGE.back), PAGE_MS, '').catch(() => undefined)
      }
    })
  }

  /** The page's screen made taller by what its scrolled block hides; how much of the block is still out of sight. */
  private async growScreen(t: Tab, d: Debugger, hidden: number): Promise<number> {
    const m = await this.metrics(d)
    const k = this.layoutPx(m)
    let height = Math.round(m.cssVisualViewport.clientHeight * k)
    let left = hidden
    for (let i = 0; i < GROW_TRIES && left > 1; i++) {
      const next = Math.min(SHOT_MAX_SIDE, height + Math.ceil(left * k))
      if (next <= height) break
      await this.setHeight(t, d, next)
      const now = Number(await within(this.inPage(t, SHOT_PAGE.hidden), PAGE_MS, 'страница не отвечает'))
      // (a block of a height of its own does not grow with the screen: the screen stays as it was)
      if (now >= left) {
        await this.setHeight(t, d, height)
        break
      }
      height = next
      left = now
    }
    return left
  }
  private async setHeight(t: Tab, d: Debugger, height: number): Promise<void> {
    const dv = t.t.device
    await d.sendCommand('Emulation.setDeviceMetricsOverride', dv ? deviceMetrics(dv, t.devScale ?? 1, height) : { width: 0, height, deviceScaleFactor: 0, mobile: false })
  }
  private async sizeBack(t: Tab, d: Debugger): Promise<void> {
    if (t.t.device) return this.devices.apply(t, true)
    await d.sendCommand('Emulation.clearDeviceMetricsOverride').catch(() => undefined)
  }

  /** CSS px of the page → px of its screen (its zoom, a phone's fitting of a wide page). */
  private layoutPx(m: PageMetrics): number {
    return (m.cssVisualViewport.zoom || 1) * (m.cssVisualViewport.scale || 1)
  }
  private async metrics(d: Debugger): Promise<PageMetrics> {
    return (await d.sendCommand('Page.getLayoutMetrics')) as PageMetrics
  }
  /** The picture's px per px of the page's screen: a phone's own density, else the monitor's (the page's zoom left out). */
  private async density(t: Tab): Promise<number> {
    const dv = t.t.device
    if (dv?.mobile) return dv.dpr
    const all = await within(this.inPage(t, 'devicePixelRatio'), PAGE_MS, 'страница не отвечает').catch(() => 1)
    return Number(all) / (t.view.webContents.getZoomFactor() || 1) || 1
  }
  private async capture(d: Debugger, how: Record<string, unknown>): Promise<Buffer> {
    const r = (await within(d.sendCommand('Page.captureScreenshot', { format: 'png', ...how }), PAGE_MS, 'страница не нарисована')) as { data?: string }
    if (!r.data) throw new Error('страница не нарисована')
    return Buffer.from(r.data, 'base64')
  }
  private inPage(t: Tab, code: string): Promise<unknown> {
    return t.view.webContents.executeJavaScriptInIsolatedWorld(SHOT_WORLD, [{ code }])
  }
  /** The protocol taken for the picture only, let go after. */
  private async withProtocol<T>(t: Tab, fn: (d: Debugger) => Promise<T>): Promise<T> {
    const d = this.host.cdp.use(t, 'shot')
    try {
      return await fn(d)
    } finally {
      this.host.cdp.drop(t, 'shot')
    }
  }
}
