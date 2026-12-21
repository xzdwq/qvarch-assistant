import type { ChatRoom } from '../transport/chat'
import type { AppSection } from '../appSections'

/**
 * The agent panel's one list of every chat: newest update first (the pinned on top), grouped by the chat's folder of
 * the computer, by the section it was started from, or not at all; each row with when the chat was made and what it is
 * bound to (its notes, its folders) — one by its name, several by their count.
 */

/** How the panel's list is grouped. */
export const PANEL_GROUPINGS = ['places', 'sections', 'none'] as const
export type PanelGrouping = (typeof PANEL_GROUPINGS)[number]
export const PANEL_GROUPING_LOOK: Record<PanelGrouping, { icon: string; label: string; none: string }> = {
  places: { icon: 'folder', label: 'По местам', none: 'Без папки' },
  sections: { icon: 'grid', label: 'По разделам', none: 'Раздел не известен' },
  none: { icon: 'list', label: 'Без групп', none: '' },
}

/** Where each chat's section (the one it was started from) is kept (this computer). */
export const ROOM_SECTIONS_KEY = 'qa.agent.roomSections'

/** When a chat last changed: its last message, else when it was made. */
export const chatUpdatedAt = (r: Pick<ChatRoom, 'last' | 'createdAt'>): number => r.last?.at ?? r.createdAt ?? 0

/** The list's order: the pinned first (as pinned), then the latest updated. */
export function byUpdate<T extends Pick<ChatRoom, 'id' | 'last' | 'createdAt'>>(rooms: readonly T[], pinned: readonly string[]): T[] {
  const pin = new Map(pinned.map((id, i) => [id, i]))
  const pinRank = (r: T) => pin.get(r.id) ?? Number.MAX_SAFE_INTEGER
  return [...rooms].sort((a, b) => pinRank(a) - pinRank(b) || chatUpdatedAt(b) - chatUpdatedAt(a))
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
