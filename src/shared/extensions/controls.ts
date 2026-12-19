import { sitesMatch, type BrowserExtension, type ControlPlace } from './model'

/**
 * An extension's buttons: put by its background (the extension's own — always there while it runs) or by a page
 * script (that tab's — gone with its page). Each says how it looks and where it would stand; the person may move it
 * (the extension's `places`), the extension never overrides that.
 */

/** What a script says of a button (every field optional: a change keeps the rest). */
export interface ControlSpec {
  /** A text shown on it (a track's name, a count); with an icon — after it. */
  text?: string
  /** One of the app's icons (play, pause, skipBack, skipForward, heart…); unknown — the text alone. */
  icon?: string
  /** Its tooltip. */
  title?: string
  /** Where it would stand (the person's choice wins). */
  place?: 'bar' | 'tab'
  /** Shown pressed (a mode on, a track playing). */
  active?: boolean
  /** Its order among the extension's buttons (smaller — further left). */
  order?: number
  /** A value it turns, 0–100 (a volume, a speed…): the wheel over it changes it (`onChange`); none — a plain button. */
  value?: number
  /** How much one turn of the wheel changes it (1–50; 5 by default). */
  step?: number
}
/** A button as the window draws it. */
export interface ExtControl {
  extId: string
  id: string
  /** The page's tab that put it (none — the background's). */
  tabId?: string
  text: string
  icon: string
  title: string
  active: boolean
  order: number
  /** Where it stands: the person's choice, else the script's, else the bar. */
  place: ControlPlace
  /** The value it turns by the wheel, 0–100 (none — a plain button). */
  value?: number
  step: number
}

const STEP_DEFAULT = 5
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** A value after one turn of the wheel (up — more), kept within 0–100. */
export const wheelValue = (value: number, step: number, deltaY: number): number => clamp(Math.round(value + (deltaY < 0 ? step : -step)), 0, 100)

const LIMITS = { id: 60, text: 60, icon: 40, title: 300 }
/** Buttons one extension may have at once (a runaway script does not flood the bar). */
export const MAX_CONTROLS = 20

/** A button's id as given ('' — not one). */
export const controlId = (v: unknown): string => (typeof v === 'string' ? v.trim().slice(0, LIMITS.id) : '')

/** A script's word on a button, over what it was: every field checked. */
export function mergeControlSpec(was: ControlSpec, raw: unknown): ControlSpec {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const str = (k: 'text' | 'icon' | 'title', max: number) => (r[k] === undefined ? was[k] : String(r[k]).slice(0, max))
  return {
    text: str('text', LIMITS.text),
    icon: str('icon', LIMITS.icon),
    title: str('title', LIMITS.title),
    place: r.place === 'bar' || r.place === 'tab' ? r.place : was.place,
    active: r.active === undefined ? was.active : !!r.active,
    order: r.order === undefined ? was.order : Number(r.order) || 0,
    value: r.value === undefined ? was.value : r.value === null ? undefined : clamp(Number(r.value) || 0, 0, 100),
    step: r.step === undefined ? was.step : clamp(Number(r.step) || 1, 1, 50),
  }
}

/**
 * A button as drawn: its spec, where the person put it. `tabHidden` — its page is a tab not shown (a site kept in
 * the background): a button it puts on its tab stands on the bar.
 */
export function controlView(ext: BrowserExtension, id: string, spec: ControlSpec, tabId?: string, tabHidden = false): ExtControl {
  const place = ext.places[id] ?? spec.place ?? 'bar'
  return {
    extId: ext.id,
    id,
    ...(tabId ? { tabId } : {}),
    text: spec.text ?? '',
    icon: spec.icon ?? '',
    title: spec.title ?? '',
    active: !!spec.active,
    order: spec.order ?? 0,
    place: tabHidden && place === 'tab' ? 'bar' : place,
    ...(spec.value !== undefined ? { value: spec.value } : {}),
    step: spec.step ?? STEP_DEFAULT,
  }
}

/** Buttons in order: by extension (as listed), then their own order. */
function ordered(list: ExtControl[], exts: readonly BrowserExtension[]): ExtControl[] {
  const rank = new Map(exts.map((x, i) => [x.id, i]))
  return list.sort((a, b) => (rank.get(a.extId) ?? 0) - (rank.get(b.extId) ?? 0) || a.order - b.order)
}
/** The buttons of the bar, in order. */
export const barControls = (list: readonly ExtControl[], exts: readonly BrowserExtension[]): ExtControl[] =>
  ordered(
    list.filter((c) => c.place === 'bar'),
    exts,
  )
/**
 * A page button of a site open in more than one tab stands on the bar once: from the page `rank` puts first (the
 * smallest; the kept one, then the playing one). The background's buttons and those on tabs are left as they are.
 */
export function oneOnBar(list: readonly ExtControl[], rank: (tabId?: string) => number): ExtControl[] {
  const best = new Map<string, ExtControl>()
  for (const c of list) {
    if (c.place !== 'bar' || !c.tabId) continue
    const key = `${c.extId}|${c.id}`
    const was = best.get(key)
    if (!was || rank(c.tabId) < rank(was.tabId)) best.set(key, c)
  }
  return list.filter((c) => c.place !== 'bar' || !c.tabId || best.get(`${c.extId}|${c.id}`) === c)
}
/**
 * The buttons on one tab: those its page put there, and the background's ones placed on tabs — on every tab of
 * the extension's sites.
 */
export function tabControls(list: readonly ExtControl[], exts: readonly BrowserExtension[], tabId: string, url: string): ExtControl[] {
  const byId = new Map(exts.map((x) => [x.id, x]))
  const mine = (c: ExtControl) => (c.tabId ? c.tabId === tabId : sitesMatch(byId.get(c.extId)?.sites ?? [], url))
  return ordered(
    list.filter((c) => c.place === 'tab' && mine(c)),
    exts,
  )
}
