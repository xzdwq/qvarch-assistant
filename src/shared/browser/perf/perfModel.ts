/**
 * A page's load measured apart from the screen (a page never shown, of the browser's profile): as a device, on a
 * network held back, its cache off (a first visit) — what it loaded (every file, its size and time), how fast it showed
 * (Web Vitals), what it plays (videos, animations). Any AI reads it as a report (page_perf).
 */
import { NETWORK_PRESETS } from '../networkThrottle'

/** The devices a page is measured as: the screen's size, density, touch, a phone's User-Agent. */
export const PERF_DEVICES = [
  { id: 'desktop', title: 'Компьютер 1366×768', w: 1366, h: 768, dpr: 1, mobile: false },
  { id: 'mobile', title: 'Телефон 390×844', w: 390, h: 844, dpr: 3, mobile: true },
] as const
export type PerfDeviceId = (typeof PERF_DEVICES)[number]['id']
export const perfDevice = (id: unknown) => PERF_DEVICES.find((d) => d.id === id) ?? PERF_DEVICES[0]

/** The networks: not held back, or one of the browser's presets (DevTools' numbers). */
export const PERF_NETWORKS = ['none', ...NETWORK_PRESETS.filter((p) => !p.profile.offline).map((p) => p.id)] as const
export type PerfNetworkId = (typeof PERF_NETWORKS)[number]
export const perfNetwork = (id: unknown): PerfNetworkId => PERF_NETWORKS.find((n) => n === id) ?? 'none'
export const perfNetworkTitle = (id: PerfNetworkId): string => NETWORK_PRESETS.find((p) => p.id === id)?.title ?? 'без ограничений'

/** How long the page is watched after it loaded, ms: by default, at most (a video keeps loading meanwhile). */
export const PERF_SETTLE_MS = { def: 5000, max: 20_000 } as const
/** The whole measuring at most, ms (a page that never loads — said so). */
export const PERF_TIMEOUT_MS = 60_000

/** A phone's User-Agent made of the browser's own: its platform part a phone's, «Mobile» before Safari. */
export function mobileUa(ua: string): string {
  const phone = ua.replace(/\([^)]*\)/, '(Linux; Android 14; Pixel 8)')
  return /\bMobile\b/.test(phone) ? phone : phone.replace(/(\sSafari\/)/, ' Mobile$1')
}

/** A file the page loaded (a request: a video in parts — several of one address). */
export interface PerfResource {
  url: string
  /** The protocol's type: Document, Script, Stylesheet, Image, Media, Font, XHR, Fetch… */
  type: string
  mime?: string
  status?: number
  /** Bytes that came over the network (headers too); 0 — from a cache. */
  bytes: number
  /** From the request to its end, ms. */
  ms: number
  /** It failed: the network's words. */
  failed?: string
  /** Stopped by the page itself (a lazy picture's source changed, a navigation) — not a failure. */
  canceled?: boolean
  /** Still coming when the measuring ended (a video streaming): its bytes — what came so far. */
  unfinished?: boolean
  /** Its Cache-Control header (none — not said by the server). */
  cache?: string
}

/** A video on the page, as it stands after the wait. */
export interface PerfVideo {
  src: string
  poster: string
  preload: string
  autoplay: boolean
  loop: boolean
  muted: boolean
  /** Its own frame size and the box it is drawn in. */
  w: number
  h: number
  box: [number, number]
  duration: number
  /** Seconds loaded (up to which point). */
  buffered: number
}

/** An animation running on the page: what, where, which properties (their cost — by the inspector's rule). */
export interface PerfAnimation {
  kind: 'css' | 'transition' | 'js'
  name: string
  target: string
  props: string[]
  duration: number
  infinite: boolean
}

/** What the page says of itself after the wait (the page script). */
export interface PerfPage {
  ttfb?: number
  fcp?: number
  dcl?: number
  load?: number
  lcp?: { t: number; el: string; url?: string }
  cls: number
  longTasks: { count: number; ms: number }
  domNodes: number
  videos: PerfVideo[]
  animations: PerfAnimation[]
  /**
   * Pictures: without width and height (the layout jumps when they come), loaded below the fold without lazy loading,
   * held for later (a placeholder shown — the page's own lazy loading), far larger than drawn (the heaviest first).
   */
  images: { total: number; noSize: number; eagerBelow: number; held: number; dpr: number; oversized: PerfOversized[] }
}
/** A picture that came far larger than its box (at the screen's density). */
export interface PerfOversized {
  src: string
  nw: number
  nh: number
  cw: number
  ch: number
  srcset: boolean
}

/** A measuring as done: how, what came, how long it took. */
export interface PerfRun {
  url: string
  device: PerfDeviceId
  network: PerfNetworkId
  /** Watched after its load, ms. */
  settleMs: number
  /** Scrolled to its end meanwhile (what waits for scrolling — loaded and counted). */
  scroll?: boolean
  resources: PerfResource[]
  page?: PerfPage
  /** The page did not load / the measuring failed. */
  error?: string
}
