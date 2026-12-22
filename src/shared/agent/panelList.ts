import type { ChatRoom } from '../transport/chat'
import type { AppSection } from '../appSections'

/**
 * The agent panel's one list of every chat: newest update first (the pinned on top), grouped by the chat's folder of
 * the computer, by the section it was started from, or not at all; each row with when the chat was made and what it is
 * bound to (its notes, its folders) — one by its name, several by their count.
 */

/** The day groups of the list grouped by date, in their order (the pinned — a group of their own, first). */
export const DATE_GROUPS = ['pinned', 'today', 'yesterday', 'week', 'month', 'earlier'] as const
export type DateGroup = (typeof DATE_GROUPS)[number]
export const DATE_GROUP_LABEL: Record<DateGroup, string> = {
  pinned: 'Закреплённые',
  today: 'Сегодня',
  yesterday: 'Вчера',
  week: 'На этой неделе',
  month: 'В этом месяце',
  earlier: 'Раньше',
}

/** How the panel's list is grouped. */
export const PANEL_GROUPINGS = ['dates', 'places', 'sections', 'none'] as const
export type PanelGrouping = (typeof PANEL_GROUPINGS)[number]
/** Each grouping's look: its icon, name, the head of the chats with no group; `order` — its heads in a fixed order. */
export const PANEL_GROUPING_LOOK: Record<PanelGrouping, { icon: string; label: string; none: string; order?: readonly string[] }> = {
  dates: { icon: 'calendar', label: 'По дате', none: DATE_GROUP_LABEL.earlier, order: DATE_GROUPS.map((g) => DATE_GROUP_LABEL[g]) },
  places: { icon: 'folder', label: 'По местам', none: 'Без папки' },
  sections: { icon: 'grid', label: 'По разделам', none: 'Раздел не известен' },
  none: { icon: 'list', label: 'Без групп', none: '' },
}

/** How the panel's list is ordered (the pinned always on top, as pinned). */
export const PANEL_SORTS = ['updated', 'created', 'title'] as const
export type PanelSort = (typeof PANEL_SORTS)[number]
export const PANEL_SORT_LOOK: Record<PanelSort, { icon: string; label: string }> = {
  updated: { icon: 'clock', label: 'Сначала обновлённые' },
  created: { icon: 'calendar', label: 'Сначала новые' },
  title: { icon: 'heading', label: 'По названию' },
}

/** Where each chat's section (the one it was started from) is kept (this computer). */
export const ROOM_SECTIONS_KEY = 'qa.agent.roomSections'

type Sortable = Pick<ChatRoom, 'id' | 'title' | 'last' | 'createdAt'>

/** When a chat last changed: its last message, else when it was made. */
export const chatUpdatedAt = (r: Pick<ChatRoom, 'last' | 'createdAt'>): number => r.last?.at ?? r.createdAt ?? 0
/** The time a chat is placed by: when it was made (sorted so), else its last change. */
export const chatTimeFor = (r: Pick<ChatRoom, 'last' | 'createdAt'>, sort: PanelSort): number => (sort === 'created' ? (r.createdAt ?? 0) : chatUpdatedAt(r))

const titleOrder = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' })
/** Two chats compared by a sort (ties — the latest updated first). */
const SORT_COMPARE: Record<PanelSort, (a: Sortable, b: Sortable) => number> = {
  updated: (a, b) => chatUpdatedAt(b) - chatUpdatedAt(a),
  created: (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0) || chatUpdatedAt(b) - chatUpdatedAt(a),
  title: (a, b) => titleOrder.compare(a.title.trim(), b.title.trim()) || chatUpdatedAt(b) - chatUpdatedAt(a),
}

/** The list's order: the pinned first (as pinned), then by the sort. */
export function sortChats<T extends Sortable>(rooms: readonly T[], pinned: readonly string[], sort: PanelSort = 'updated'): T[] {
  const pin = new Map(pinned.map((id, i) => [id, i]))
  const pinRank = (r: T) => pin.get(r.id) ?? Number.MAX_SAFE_INTEGER
  const compare = SORT_COMPARE[sort]
  return [...rooms].sort((a, b) => pinRank(a) - pinRank(b) || compare(a, b))
}

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
/**
 * The day group of a moment, by the calendar of `now`: today (a moment ahead too — a clock off), yesterday, this week
 * (from Monday), this month, earlier (none known — earlier).
 */
export function dateGroup(at: number, now: Date): Exclude<DateGroup, 'pinned'> {
  if (!at) return 'earlier'
  const today = dayStart(now)
  if (at >= today) return 'today'
  // (by the calendar's days, not 24 hours: a change to summer time is no day)
  const yesterday = dayStart(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  if (at >= yesterday) return 'yesterday'
  const weekStart = dayStart(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)))
  if (at >= weekStart) return 'week'
  if (at >= new Date(now.getFullYear(), now.getMonth(), 1).getTime()) return 'month'
  return 'earlier'
}

/**
 * The section a chat belongs to: a chat of a note (its home, a comment, a shared note's) — the notebook; else the
 * section it was started from, as kept; none known — none.
 */
export function chatSection(r: Pick<ChatRoom, 'doc' | 'space'>, inNote: boolean, kept: AppSection | undefined): AppSection | undefined {
  if (inNote || r.doc || r.space) return 'notebook'
  return kept
}

/** What a row says of a chat's bindings of one kind: one — its name; several — their count (all of them in its hint). */
export interface BindBadge {
  /** One binding: its name. */
  name?: string
  count: number
  hint: string
}
/** A binding shown on a row: its icon, what it is, what it says. */
export interface RowBadge {
  icon: string
  what: string
  badge: BindBadge
}
export function bindBadge(names: readonly string[]): BindBadge | undefined {
  if (!names.length) return undefined
  return { ...(names.length === 1 ? { name: names[0] } : {}), count: names.length, hint: names.join('\n') }
}

const pad2 = (n: number) => String(n).padStart(2, '0')
/** When a chat was made, as a row shows it: its date and time always (another year — with it). */
export function madeStamp(at: number, now: Date): string {
  const d = new Date(at)
  const day = `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}${d.getFullYear() === now.getFullYear() ? '' : `.${String(d.getFullYear()).slice(2)}`}`
  return `${day} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}
