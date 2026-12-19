import { keepsPage, type BrowserExtension } from './model'

/**
 * The sites the extensions keep open in the background, brought in line with them: each extension keeping a site
 * has its one page — the site open already in a plain tab is taken as it (never a second copy: two players, two sets
 * of buttons); none — a hidden one opened (sent to the new address when that changed). One that no longer keeps it —
 * its hidden page closed, a page shown as a tab left as a plain tab (the person is looking at it).
 */

/** A tab as the plan sees it. */
export interface KeptTab {
  id: string
  /** Its address now. */
  url?: string
  /** The extension keeping this page (none — a plain tab). */
  keptBy?: string
  /** Not shown as a tab (in the background). */
  hidden?: boolean
}
export interface KeptPlan {
  open: Array<{ extId: string; url: string }>
  /** Plain tabs of the site taken as its page (they stay where they are). */
  adopt: Array<{ id: string; extId: string; url: string }>
  close: string[]
  release: string[]
  go: Array<{ id: string; url: string }>
}

/** An http(s) address's origin ('' — none). */
const originOf = (url: string | undefined): string => {
  try {
    const o = new URL(url ?? '').origin
    return /^https?:/.test(o) ? o : ''
  } catch {
    return ''
  }
}
const sameSite = (a: string | undefined, b: string | undefined) => !!originOf(a) && originOf(a) === originOf(b)

/** What to do now; `urls` — the address each kept page was opened at. */
export function keptPlan(list: readonly BrowserExtension[], tabs: readonly KeptTab[], urls: ReadonlyMap<string, string>): KeptPlan {
  const want = new Map(list.filter(keepsPage).map((x) => [x.id, x.keepOpen]))
  const plan: KeptPlan = { open: [], adopt: [], close: [], release: [], go: [] }
  const has = new Set<string>()
  for (const t of tabs) {
    if (!t.keptBy) continue
    const url = want.get(t.keptBy)
    if (url === undefined) {
      if (t.hidden) plan.close.push(t.id)
      else plan.release.push(t.id)
      continue
    }
    has.add(t.keptBy)
    if (urls.get(t.keptBy) !== url) plan.go.push({ id: t.id, url })
  }
  const taken = new Set<string>()
  for (const [extId, url] of want) {
    if (has.has(extId)) continue
    const plain = tabs.find((t) => !t.keptBy && !taken.has(t.id) && sameSite(t.url, url))
    if (plain) {
      taken.add(plain.id)
      plan.adopt.push({ id: plain.id, extId, url })
    } else plan.open.push({ extId, url })
  }
  return plan
}

/** A plain tab about to open at `url`: the hidden page of that site, if one waits in the background (shown instead). */
export function keptTabFor(url: string, tabs: readonly KeptTab[]): string | undefined {
  return tabs.find((t) => t.keptBy && t.hidden && sameSite(t.url, url))?.id
}
