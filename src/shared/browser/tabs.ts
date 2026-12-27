import { shortId } from '../id'
import type { DeviceMode } from './devices'

/**
 * Браузер: tabs (each a page of its own, a profile apart from the app), one or two panes, bookmarks, the history,
 * saved logins, the section's settings — the data the main process and the window share.
 */
export interface BrowserTab {
  id: string
  url: string
  title: string
  /** The icon of the page now shown (data:): none — not known yet; '' — the page has none. */
  favicon?: string
  /** The address its page was asked by (the site may have led it elsewhere: a home page, through a sign-in). */
  from?: string
  loading: boolean
  canBack: boolean
  canFwd: boolean
  /** The page's zoom, %. */
  zoom: number
  /** The developer tools are open (docked under the page). */
  devtools?: boolean
  /** The inspector is on (the element under the pointer framed, the log, the site's passport). */
  inspect?: boolean
  /** The rulers are shown over the page. */
  ruler?: boolean
  /** The device mode: the page as on that device. */
  device?: DeviceMode
  /** Its page plays sound now. */
  audible?: boolean
  /** Its sound turned off by the person (kept while the page sleeps and wakes). */
  muted?: boolean
  /** Its page shows an API description: the viewer's name (Swagger UI, Scalar, Redoc). */
  apiDocs?: string
  /** Asleep: not looked at for a while, its page unloaded (it loads again when shown). */
  asleep?: boolean
  /** The extension keeping this page open in the background (its site's page: never asleep; closed — hidden again). */
  keptBy?: string
  /** Not a tab of the strip now: the page lives in the background (an extension keeps it). */
  hidden?: boolean
  /** The page did not open (no network, a bad certificate…), or its process is gone / hangs (`gone`). */
  error?: { code: number; desc: string; url: string; cert?: boolean; host?: string; gone?: PageGone }
}
/** What became of a page's process: it ended (crashed, killed, out of memory) or it does not answer. */
export const PAGE_GONE = ['crashed', 'hung'] as const
export type PageGone = (typeof PAGE_GONE)[number]
/**
 * How each is told on the page's place («Перезапустить» starts its process again at the same address, the site's
 * caches cleared first; `crashed` — its reason told too: goneReasonText).
 */
export const PAGE_GONE_TEXT: Record<PageGone, { title: string; hint: string }> = {
  crashed: { title: 'Страница перестала работать', hint: 'Перезапуск сбросит кэш этого сайта (вход и данные сайта останутся) и откроет страницу снова по тому же адресу.' },
  hung: { title: 'Страница не отвечает', hint: 'Скрипт страницы занят и не отвечает. Можно подождать — сообщение уйдёт само, когда она ответит, — или перезапустить её.' },
}
export interface Bookmark {
  id: string
  title: string
  /** None — a folder. */
  url?: string
  /** The site's icon (data:) — saved with it. */
  icon?: string
  children?: Bookmark[]
}
/** A page's connection: plain http, or its certificate. */
export interface CertInfo {
  host: string
  secure: boolean
  /** Chromium found the certificate fine. */
  ok?: boolean
  /** The check's result (net::OK, net::ERR_CERT_…). */
  result?: string
  /** Opened anyway (the user accepted a bad one). */
  trusted?: boolean
  subject?: Record<string, string>
  issuer?: Record<string, string>
  validFrom?: number
  validTo?: number
  san?: string[]
  serial?: string
  sha256?: string
  keySha256?: string
  /** The issuers up to the root. */
  chain?: string[]
}
/** A saved login (the password itself is asked for one by one). */
export interface PasswordInfo {
  id: string
  origin: string
  username: string
  saved: number
  used?: number
}
export interface HistoryItem {
  url: string
  title: string
  last: number
  count: number
  /** Typed by hand in the address line: how many times, the last time (the suggestions weigh it more). */
  typed?: number
  typedAt?: number
}
/** One opening of a page (the history, by days). */
export interface Visit {
  id: string
  url: string
  title: string
  at: number
}
export interface BrowserSettings {
  /** Pages opened are remembered (the history, the address line's suggestions). */
  history: boolean
  /** The User-Agent the pages see; '' — the built-in one (Chrome). */
  ua: string
  /**
   * Sites with a bad certificate (own / expired / for another name) open without asking — internal sites. The
   * lock before the address turns red; the connection is not proven safe then.
   */
  acceptBadCerts: boolean
  /** The domains given the Windows sign-in by themselves, as typed (shared/browser/signInDomains); '' — no site. */
  signInDomains: string
  /** A tab not looked at for this many minutes falls asleep — its page process is freed (0 — never). */
  sleepMin: number
  /**
   * The camera, the microphone and reading the clipboard given to every site that asks (a scenario of a site that
   * uses them runs here too); off — refused to every site. Nothing is asked of the person.
   */
  sitePermissions: boolean
  /** Every page frames the element under the pointer (its card beside it) — on its own, the inspector on or not. */
  elementFrame: boolean
  /**
   * The pages' processes run in Chromium's sandbox. Off — as the app's own windows run: when the system's protection
   * (application control, an antivirus) does not let the sandboxed process start. For pages opened from then on.
   */
  pageSandbox: boolean
  /** Chromium's command-line switches, a line each (shared/browser/chromeSwitches) — put on at the app's start. */
  switches: string
}
export const DEFAULT_BROWSER_SETTINGS: BrowserSettings = { history: true, ua: '', acceptBadCerts: true, signInDomains: '', sleepMin: 15, sitePermissions: true, elementFrame: false, pageSandbox: true, switches: '' }

export const browserId = () => shortId()
/** What the address line turns into a URL: a host → https, words → a search. */
const SEARCH_URL = 'https://www.google.com/search?q='
/** Text the address line would search for (not open as an address). */
export const isSearchText = (text: string): boolean => toUrl(text).startsWith(SEARCH_URL)
export function toUrl(text: string): string {
  const t = text.trim()
  if (!t) return 'about:blank'
  if (/^(https?|file|about|data|view-source):/i.test(t)) return t
  if (/^localhost(:\d+)?(\/|$)/i.test(t) || /^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/|$)/.test(t)) return `http://${t}`
  if (!/\s/.test(t) && /^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/.test(t)) return `https://${t}`
  return `${SEARCH_URL}${encodeURIComponent(t)}`
}
