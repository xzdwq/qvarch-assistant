import { isTabGroupColor, TAB_GROUP_COLORS, type TabGroupColor } from './tabStrip'

/**
 * The Браузер section's open tabs, kept between runs (and across updates): the addresses of each pane in order and
 * which of them is shown. A blank tab is ''.
 */
export interface BrowserSession {
  panes: SessionPane[]
}
/** A kept pane: its addresses, the shown one; its pinned tabs and groups — by the tabs' places in `urls`. */
export interface SessionPane {
  urls: string[]
  active: number
  pinned?: number[]
  groups?: Array<{ name: string; color: TabGroupColor; tabs: number[]; folded?: boolean }>
}

/** At most this many panes (the section shows one or two). */
const MAX_PANES = 2
/** At most this many tabs in a pane are kept. */
const MAX_TABS = 100
/** An address longer than this is not kept (a data: page, a huge query). */
const MAX_URL = 8000
/** What a kept tab may open again: the web, a local file, the page source viewer; anything else — a blank tab. */
const KEPT_URL = /^(https?:|file:|qa-source:)/i

/** One tab's address as kept: one it may open again, else blank (''). */
function keptUrl(u: unknown): string {
  return typeof u === 'string' && u.length <= MAX_URL && KEPT_URL.test(u) ? u : ''
}

/** At most this many characters of a group's name are kept. */
const MAX_GROUP_NAME = 80
/** Tab places as read: whole numbers within the pane's tabs, each once. */
function placesIn(raw: unknown, count: number): number[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((i, k, a): i is number => Number.isInteger(i) && i >= 0 && i < count && a.indexOf(i) === k)
}
/** A pane's pinned tabs and groups as read (a tab pinned or in one group at most); none — nothing added. */
function stripOf(p: Record<string, unknown>, count: number): Pick<SessionPane, 'pinned' | 'groups'> {
  const pinned = placesIn(p.pinned, count)
  const taken = new Set(pinned)
  const groups: NonNullable<SessionPane['groups']> = []
  for (const g of Array.isArray(p.groups) ? (p.groups as unknown[]) : []) {
    const r = (g ?? {}) as Record<string, unknown>
    const tabs = placesIn(r.tabs, count).filter((i) => !taken.has(i))
    if (!tabs.length) continue
    tabs.forEach((i) => taken.add(i))
    groups.push({ name: typeof r.name === 'string' ? r.name.slice(0, MAX_GROUP_NAME) : '', color: isTabGroupColor(r.color) ? r.color : TAB_GROUP_COLORS[0], tabs, ...(r.folded === true ? { folded: true } : {}) })
  }
  return { ...(pinned.length ? { pinned } : {}), ...(groups.length ? { groups } : {}) }
}

/**
 * A session as read or sent (anything): its panes with at least one tab, the shown one within them, their pinned
 * tabs and groups; nothing valid in it — none.
 */
export function cleanSession(raw: unknown): BrowserSession | undefined {
  const panes = (raw as { panes?: unknown } | null | undefined)?.panes
  if (!Array.isArray(panes)) return undefined
  const out: BrowserSession['panes'] = []
  for (const p of panes) {
    const urls = (p as { urls?: unknown } | null)?.urls
    if (!Array.isArray(urls) || !urls.length) continue
    const kept = urls.slice(0, MAX_TABS).map(keptUrl)
    const a = Number((p as { active?: unknown }).active)
    out.push({ urls: kept, active: Number.isInteger(a) ? Math.min(Math.max(0, a), kept.length - 1) : 0, ...stripOf(p as Record<string, unknown>, kept.length) })
    if (out.length === MAX_PANES) break
  }
  return out.length ? { panes: out } : undefined
}
