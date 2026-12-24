import { siteMatch, type BrowserHook, type HookSearch } from '../hooks'
import { isAppArea } from './appAreas'

/**
 * The Браузер's extensions: each one the person's own, made in the app. Its parts, each optional: its sites' pages
 * get its CSS and its JS (the page script talks to the extension through `qa`); its search looks into the sites'
 * answers; its background — code in a process of its own, alive while it is on — puts buttons on the bar and the
 * tabs, hears its pages, keeps data and sees (and may change or stop) the browser's traffic. A hook of old is an
 * extension with a page part and a search only.
 */

/** Where an extension's button stands: on the bookmarks bar (right), on its tab, or nowhere (hidden by the person). */
export const CONTROL_PLACES = ['bar', 'tab', 'hidden'] as const
export type ControlPlace = (typeof CONTROL_PLACES)[number]
export const isControlPlace = (p: unknown): p is ControlPlace => (CONTROL_PLACES as readonly unknown[]).includes(p)
/** How the places are named in the menus. */
export const CONTROL_PLACE_LABELS: Record<ControlPlace, string> = { bar: 'На панели закладок', tab: 'На вкладке', hidden: 'Скрыть' }

/** The sites pattern that means every site. */
export const ALL_SITES = '*'

export interface BrowserExtension {
  id: string
  name: string
  on: boolean
  /** Its sites, one pattern each (app.example.com, *.example.com, an address prefix; `*` — every site). */
  sites: string[]
  /** Put onto every page of its sites. */
  css: string
  /** Run on every page of its sites when it is ready (in the page's own world; `qa` — the extension's link). */
  js: string
  /** The background's code ('' — none): a process of its own while the extension is on. */
  background: string
  /**
   * The traffic it watches goes through it only: its background down, not started yet or too slow — those requests
   * are blocked, never let through unseen (before it has said what it watches — every request of its sites).
   */
  strict: boolean
  search: HookSearch
  /** The app's areas its background may use (`ext.app.<area>`); none — the app is closed to it. */
  access: string[]
  /** Where the person put its buttons (a button's id → its place); none — where the extension puts it. */
  places: Record<string, ControlPlace>
  /**
   * A page of its site kept open in the background while it is on ('' — none): the extension works with no tab open
   * (a player plays on); «Открыть во вкладке» shows that very page, its tab closed — back to the background.
   */
  keepOpen: string
  /** Its buttons on the bar folded into one (the person's choice). */
  folded: boolean
}

const LIMITS = { name: 200, site: 300, sites: 50, css: 200_000, js: 500_000, background: 500_000, url: 2000 }
/** An address a page may be kept at: http(s) only ('' — none). */
const pageUrl = (v: unknown): string => {
  const s = String(v ?? '').trim()
  return /^https?:\/\/\S+$/i.test(s) && s.length <= LIMITS.url ? s : ''
}

export const newExtension = (id: string, site: string): BrowserExtension => ({
  id,
  name: site ? `Расширение ${site}` : 'Новое расширение',
  on: true,
  sites: site ? [site] : [],
  css: '',
  js: '',
  background: '',
  strict: false,
  search: { on: false, query: '', regex: false, types: ['fetch', 'document'], maxMb: 20 },
  access: [],
  places: {},
  keepOpen: '',
  folded: false,
})

/** A hook of old as an extension (the same id: what its search found stays its own). */
export const extensionFromHook = (h: BrowserHook): BrowserExtension => ({
  ...newExtension(h.id, ''),
  name: h.name,
  on: h.on,
  sites: h.site.trim() ? [h.site.trim()] : [],
  css: h.css,
  js: h.js,
  search: h.search,
})

const text = (v: unknown, fallback: string, max: number) => String(v ?? fallback).slice(0, max)

/** An extension as saved: `patch` over `base`, every field checked (the window's word is not taken as is). */
export function mergeExtension(base: BrowserExtension, patch: Partial<BrowserExtension>): BrowserExtension {
  const sites = Array.isArray(patch.sites) ? patch.sites : base.sites
  const access = Array.isArray(patch.access) ? patch.access : (base.access ?? [])
  const places = patch.places && typeof patch.places === 'object' ? patch.places : base.places
  const search = { ...base.search, ...(patch.search ?? {}) }
  return {
    id: base.id,
    name: text(patch.name, base.name, LIMITS.name),
    on: patch.on === undefined ? base.on : !!patch.on,
    sites: [...new Set(sites.map((s) => String(s).trim().slice(0, LIMITS.site)).filter(Boolean))].slice(0, LIMITS.sites),
    css: text(patch.css, base.css, LIMITS.css),
    js: text(patch.js, base.js, LIMITS.js),
    background: text(patch.background, base.background, LIMITS.background),
    strict: patch.strict === undefined ? base.strict : !!patch.strict,
    search: { ...search, maxMb: Math.min(200, Math.max(1, Number(search.maxMb) || 20)) },
    access: [...new Set(access.map(String))].filter(isAppArea),
    places: Object.fromEntries(Object.entries(places).filter(([k, p]) => k && isControlPlace(p))),
    keepOpen: patch.keepOpen === undefined ? (base.keepOpen ?? '') : pageUrl(patch.keepOpen),
    folded: patch.folded === undefined ? !!base.folded : !!patch.folded,
  }
}

/** Whether an address is one of these sites (`*` — any web page). */
export function sitesMatch(sites: readonly string[], url: string): boolean {
  return sites.some((s) => (s === ALL_SITES ? /^https?:/i.test(url) : siteMatch(s, url)))
}
/** The extensions on whose sites this address is (on ones only). */
export const extensionsFor = (list: readonly BrowserExtension[], url: string): BrowserExtension[] => list.filter((x) => x.on && sitesMatch(x.sites, url))
/** Whether it has a background to run (on, with code). */
export const runsBackground = (x: BrowserExtension): boolean => x.on && !!x.background.trim()
/** Whether it keeps a page of its site open in the background (on, with an address). */
export const keepsPage = (x: BrowserExtension): boolean => x.on && !!x.keepOpen
