import type { WebContents, WebFrameMain } from 'electron'
import type { BrowserTab } from '../../../shared/browser'
import { lookScript, type PageLook } from './viewers'

/** The page's frames, itself first (a viewer often stands in an iframe); a page of adverts is not walked whole. */
const FRAMES_MAX = 40
export const framesOf = (wc: WebContents): WebFrameMain[] => [wc.mainFrame, ...wc.mainFrame.framesInSubtree.filter((f) => f !== wc.mainFrame)].slice(0, FRAMES_MAX)

/** A frame asked; one that is gone, busy or not a page's says nothing. */
const ANSWER_MS = 2000
export async function askFrame(frame: WebFrameMain, markOnly: boolean): Promise<PageLook | undefined> {
  let timer: NodeJS.Timeout | undefined
  const late = new Promise<undefined>((done) => (timer = setTimeout(() => done(undefined), ANSWER_MS)))
  try {
    return await Promise.race([frame.executeJavaScript(lookScript(markOnly)) as Promise<PageLook>, late])
  } catch {
    return undefined
  } finally {
    clearTimeout(timer)
  }
}

/** Looked at this long after a load: a viewer draws itself a moment later, a heavy one — later still. */
const LOOKS_MS = [500, 3000]

/**
 * A tab watched for an API viewer (Swagger UI, Scalar, Redoc — in the page or in any frame of it): `apiDocs` of the
 * tab names it. Nothing is asked of the site's server.
 */
export function watchApiDocs(wc: WebContents, t: BrowserTab, changed: () => void): void {
  const timers = new Map<number, NodeJS.Timeout>()
  const set = (v: string | undefined) => {
    if (t.apiDocs === v) return
    t.apiDocs = v
    changed()
  }
  /** The page looked at now (a later one opened meanwhile — its answer is not this one's). */
  let page = 0
  const look = async () => {
    const mine = page
    if (wc.isDestroyed() || !/^(https?|file):/.test(wc.getURL())) return
    const found = (await Promise.all(framesOf(wc).map((f) => askFrame(f, true)))).find((l) => l?.viewer)
    if (mine === page && !wc.isDestroyed()) set(found?.viewer)
  }
  /** Asked for again while waiting — once is enough. */
  const soon = () => {
    for (const ms of LOOKS_MS) {
      if (timers.has(ms)) continue
      timers.set(ms, setTimeout(() => (timers.delete(ms), void look().catch(() => undefined)), ms))
    }
  }
  const stop = () => {
    for (const x of timers.values()) clearTimeout(x)
    timers.clear()
  }
  wc.on('did-start-navigation', (d) => {
    if (!d.isMainFrame || d.isSameDocument) return
    page++
    stop()
    set(undefined)
  })
  wc.on('did-frame-finish-load', soon)
  wc.on('did-navigate-in-page', soon)
  wc.once('destroyed', stop)
}
