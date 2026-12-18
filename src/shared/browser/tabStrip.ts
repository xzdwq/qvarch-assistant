/**
 * A pane's strip of tabs: pinned tabs (first, not closed until unpinned) and groups (their tabs side by side, folded
 * into one item unless open, the last one shown in each remembered). The rules are kept by `normalizeStrip` whatever
 * changed the pane (a tab opened, closed, dragged), so each action only says what it means.
 */

/** A group's colours (each a CSS variable `--tab-group-<name>`), the next free one taken by a new group. */
export const TAB_GROUP_COLORS = ['blue', 'green', 'yellow', 'red', 'purple', 'cyan', 'orange', 'grey'] as const
export type TabGroupColor = (typeof TAB_GROUP_COLORS)[number]
export const isTabGroupColor = (c: unknown): c is TabGroupColor => (TAB_GROUP_COLORS as readonly unknown[]).includes(c)

export interface TabGroup {
  id: string
  /** '' — none (the strip shows how many tabs it has). */
  name: string
  color: TabGroupColor
  /** Its tabs (their order is the pane's). */
  tabs: string[]
  /** The one of them shown last: shown again when the group is opened. */
  last?: string
}
/** What of a pane the strip works with. */
export interface StripPane {
  tabs: string[]
  active?: string
  pinned?: string[]
  groups?: TabGroup[]
}
/** An item of the strip as drawn: a tab, or a group's head (open — its tabs follow; folded — it stands for them). */
export type StripItem = { kind: 'tab'; id: string; pinned?: boolean; group?: TabGroup } | { kind: 'group'; group: TabGroup; open: boolean }

export const isPinned = (p: StripPane, id: string): boolean => !!p.pinned?.includes(id)
export const groupOf = (p: StripPane, id: string): TabGroup | undefined => p.groups?.find((g) => g.tabs.includes(id))
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i])

/**
 * The strip's rules kept (in place; a list rewritten only when it changes — safe in a watcher): pinned and grouped
 * tabs are the pane's own; a pinned tab is in no group; a tab is in one group at most; empty groups go; a tab standing
 * between two tabs of one group joins it; pinned tabs first, each group's tabs side by side (where its first one
 * stands); each group remembers the tab of it shown last.
 */
export function normalizeStrip(p: StripPane): void {
  const own = new Set(p.tabs)
  const pinned = (p.pinned ?? []).filter((id, i, a) => own.has(id) && a.indexOf(id) === i)
  if (!sameList(pinned, p.pinned ?? [])) p.pinned = pinned
  const taken = new Set(pinned)
  const groups: TabGroup[] = []
  for (const g of p.groups ?? []) {
    const tabs = g.tabs.filter((id) => own.has(id) && !taken.has(id))
    tabs.forEach((id) => taken.add(id))
    if (!tabs.length) continue
    if (!sameList(tabs, g.tabs)) g.tabs = tabs
    groups.push(g)
  }
  joinEnclosed(p.tabs, groups, new Set(pinned))
  for (const g of groups) {
    if (p.active && g.tabs.includes(p.active)) g.last = p.active
    else if (!g.last || !g.tabs.includes(g.last)) g.last = g.tabs[0]
  }
  if (groups.length !== (p.groups ?? []).length) p.groups = groups
  const order = stripOrder(p.tabs, new Set(pinned), groups)
  if (!sameList(order, p.tabs)) p.tabs = order
}
/** A tab between two tabs of one group (in the pane's order) joins it (a tab dropped there, a link opened there). */
function joinEnclosed(tabs: readonly string[], groups: TabGroup[], pinned: ReadonlySet<string>): void {
  for (const g of groups) {
    const at = tabs.map((id, i) => (g.tabs.includes(id) ? i : -1)).filter((i) => i >= 0)
    if (at.length < 2) continue
    for (let i = at[0] + 1; i < at[at.length - 1]; i++) {
      const id = tabs[i]
      if (g.tabs.includes(id) || pinned.has(id) || groups.some((o) => o !== g && o.tabs.includes(id))) continue
      g.tabs.push(id)
    }
  }
}
/** Pinned first (in their order), then the rest, each group's tabs together where its first one stands. */
function stripOrder(tabs: readonly string[], pinned: ReadonlySet<string>, groups: readonly TabGroup[]): string[] {
  const out = tabs.filter((id) => pinned.has(id))
  const placed = new Set(out)
  for (const id of tabs) {
    if (placed.has(id)) continue
    const g = groups.find((x) => x.tabs.includes(id))
    const block = g ? tabs.filter((t) => g.tabs.includes(t)) : [id]
    for (const t of block) placed.add(t)
    out.push(...block)
  }
  return out
}

/** The items to draw: pinned tabs, then each group (its head; open — its tabs after it), the other tabs. */
export function stripItems(p: StripPane, openGroup?: string): StripItem[] {
  const items: StripItem[] = []
  const seen = new Set<string>()
  for (const id of p.tabs) {
    const g = groupOf(p, id)
    if (!g) {
      items.push({ kind: 'tab', id, ...(isPinned(p, id) ? { pinned: true } : {}) })
      continue
    }
    if (seen.has(g.id)) {
      if (g.id === openGroup) items.push({ kind: 'tab', id, group: g })
      continue
    }
    seen.add(g.id)
    items.push({ kind: 'group', group: g, open: g.id === openGroup })
    if (g.id === openGroup) items.push({ kind: 'tab', id, group: g })
  }
  return items
}
/** How many tabs an item stands for in the pane's order (a folded group — all of its own; an open head — none). */
export const itemSpan = (it: StripItem): number => (it.kind === 'tab' ? 1 : it.open ? 0 : it.group.tabs.length)

/** A tab pinned (out of its group; at the end of the pinned ones). */
export function pinTab(p: StripPane, id: string): void {
  if (!p.tabs.includes(id) || isPinned(p, id)) return
  leaveGroup(p, id)
  const pinned = [...(p.pinned ?? []), id]
  p.tabs = [...p.tabs.filter((t) => pinned.includes(t) && t !== id), id, ...p.tabs.filter((t) => !pinned.includes(t))]
  p.pinned = pinned
  normalizeStrip(p)
}
/** A tab unpinned: the first of the other tabs. */
export function unpinTab(p: StripPane, id: string): void {
  if (!isPinned(p, id)) return
  p.pinned = (p.pinned ?? []).filter((t) => t !== id)
  const rest = p.tabs.filter((t) => t !== id)
  const at = rest.filter((t) => p.pinned!.includes(t)).length
  p.tabs = [...rest.slice(0, at), id, ...rest.slice(at)]
  normalizeStrip(p)
}
/** The next colour no group of the pane has (all taken — by turns). */
function freeColor(p: StripPane): TabGroupColor {
  const used = new Set((p.groups ?? []).map((g) => g.color))
  return TAB_GROUP_COLORS.find((c) => !used.has(c)) ?? TAB_GROUP_COLORS[(p.groups ?? []).length % TAB_GROUP_COLORS.length]
}
/**
 * A new group of these tabs (pinned ones left out; each leaves its group first), standing where the first of them
 * is, in their order. Its id — none made (all pinned / none of the pane's).
 */
export function newGroup(p: StripPane, ids: readonly string[], id: string): string | undefined {
  const tabs = p.tabs.filter((t) => ids.includes(t) && !isPinned(p, t))
  if (!tabs.length) return undefined
  for (const t of tabs) removeFromGroups(p, t)
  const first = p.tabs.indexOf(tabs[0])
  const rest = p.tabs.filter((t) => !tabs.includes(t))
  const at = rest.filter((t) => p.tabs.indexOf(t) < first).length
  p.tabs = [...rest.slice(0, at), ...tabs, ...rest.slice(at)]
  p.groups = [...(p.groups ?? []), { id, name: '', color: freeColor(p), tabs, last: tabs.includes(p.active ?? '') ? p.active : tabs[0] }]
  normalizeStrip(p)
  return id
}
/** A tab into a group: after its last tab (a pinned one is not grouped). */
export function addToGroup(p: StripPane, id: string, groupId: string): void {
  const g = p.groups?.find((x) => x.id === groupId)
  if (!g || !p.tabs.includes(id) || isPinned(p, id) || g.tabs.includes(id)) return
  removeFromGroups(p, id)
  const rest = p.tabs.filter((t) => t !== id)
  const end = Math.max(...g.tabs.map((t) => rest.indexOf(t)))
  rest.splice(end + 1, 0, id)
  p.tabs = rest
  g.tabs = [...g.tabs, id]
  normalizeStrip(p)
}
/** A tab out of its group: right after the group (it stays where the person sees it). */
export function leaveGroup(p: StripPane, id: string): void {
  const g = groupOf(p, id)
  if (!g) return
  removeFromGroups(p, id)
  if (g.tabs.length) {
    const rest = p.tabs.filter((t) => t !== id)
    const end = Math.max(...g.tabs.map((t) => rest.indexOf(t)))
    rest.splice(end + 1, 0, id)
    p.tabs = rest
  }
  normalizeStrip(p)
}
function removeFromGroups(p: StripPane, id: string): void {
  for (const g of p.groups ?? []) if (g.tabs.includes(id)) g.tabs = g.tabs.filter((t) => t !== id)
}
/** A group undone: its tabs stay where they are. */
export function ungroup(p: StripPane, groupId: string): void {
  p.groups = (p.groups ?? []).filter((g) => g.id !== groupId)
}
/**
 * A tab dragged to `at` (among the pane's other tabs): a pinned one stays among the pinned, another after them; one
 * dropped between two tabs of a group joins it, one dragged out of its group leaves it.
 */
export function dragTabTo(p: StripPane, id: string, at: number): void {
  if (!p.tabs.includes(id)) return
  const rest = p.tabs.filter((t) => t !== id)
  const pins = rest.filter((t) => isPinned(p, t)).length
  const pos = isPinned(p, id) ? Math.min(Math.max(0, at), pins) : Math.min(Math.max(pins, at), rest.length)
  const own = groupOf(p, id)
  const left = rest[pos - 1]
  const right = rest[pos]
  const near = (t?: string) => !!t && !!own && own.tabs.includes(t)
  if (own && !near(left) && !near(right)) removeFromGroups(p, id)
  const order = [...rest.slice(0, pos), id, ...rest.slice(pos)]
  if (!sameList(order, p.tabs)) p.tabs = order
  normalizeStrip(p)
}
/** A tab dropped onto another (its middle): together in its group, or in a new group of the two. */
export function dropOnTab(p: StripPane, id: string, target: string, newId: string): void {
  if (id === target || isPinned(p, id) || isPinned(p, target)) return
  const g = groupOf(p, target)
  if (g) addToGroup(p, id, g.id)
  else newGroup(p, [target, id], newId)
}
/** A pane's pinned tabs and groups taken into another (the panes joined; the strip keeps its rules there). */
export function mergeStrip(into: StripPane, from: StripPane): void {
  into.pinned = [...(into.pinned ?? []), ...(from.pinned ?? [])]
  into.groups = [...(into.groups ?? []), ...(from.groups ?? [])]
  normalizeStrip(into)
}
