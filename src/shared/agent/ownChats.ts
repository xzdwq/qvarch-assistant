import type { ChatRoom } from '../transport/chat'

/** Where the ids of the chats made in the agent panel are kept (this computer: the local ones are own anyway). */
export const OWN_CHATS_KEY = 'qa.agent.ownChats'

/**
 * One's own chats (outside the notes): the local ones and the rooms marked as made in the panel. A room whose note was
 * deleted is not one of them (it stays in the feed, marked as such). Newest first; the ones with no message — last.
 */
export function ownChatRooms(rooms: readonly ChatRoom[], own: ReadonlySet<string>, isLocal: (id: string) => boolean): ChatRoom[] {
  return rooms.filter((r) => isLocal(r.id) || own.has(r.id)).sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0))
}

/** Where the chats pinned in the panel are kept (this computer). */
export const PINNED_CHATS_KEY = 'qa.agent.pinnedChats'
/** The pinned chats after one was pinned / unpinned (the latest pinned — first). */
export const withPin = (pinned: readonly string[], id: string, on: boolean): string[] => (on ? [id, ...pinned.filter((x) => x !== id)] : pinned.filter((x) => x !== id))

/**
 * The panel's list in order: the chats needing the person first, then those at work (their rank: `rank`, lower —
 * higher), then the pinned, then the rest; each group keeping the list's own order (newest first).
 */
export function inPanelOrder<T extends { id: string }>(rooms: readonly T[], rank: (r: T) => number, pinned: readonly string[]): T[] {
  const pin = new Map(pinned.map((id, i) => [id, i]))
  /** A row's place: its rank, pinned or not, its pin's order, its place in the list. */
  const keyOf = (r: T, i: number) => [rank(r), pin.has(r.id) ? 0 : 1, pin.get(r.id) ?? 0, i]
  const byKey = (a: number[], b: number[]) => {
    for (let j = 0; j < a.length; j++) if (a[j] !== b[j]) return a[j] - b[j]
    return 0
  }
  return rooms
    .map((r, i) => ({ r, k: keyOf(r, i) }))
    .sort((a, b) => byKey(a.k, b.k))
    .map((x) => x.r)
}

/**
 * Rows under heads by a key (a project's folder): the groups in the order their first row comes (the list's order
 * kept — the chats needing the person lead their group and bring it up), the rows with no key last, under `none`.
 * One group only and that one keyless — no head at all.
 */
export function chatGroups<T>(rows: readonly T[], keyOf: (row: T) => string, none: string): Array<{ head: string; rows: T[] }> {
  const groups = new Map<string, T[]>()
  for (const r of rows) {
    const k = keyOf(r)
    const g = groups.get(k)
    if (g) g.push(r)
    else groups.set(k, [r])
  }
  const keyed = [...groups].filter(([k]) => k)
  const loose = groups.get('') ?? []
  if (!keyed.length) return [{ head: '', rows: loose }]
  return [...keyed.map(([head, list]) => ({ head, rows: list })), ...(loose.length ? [{ head: none, rows: loose }] : [])]
}

/** A row of the forks' tree: how deep, the last of its siblings or not, the lines going on beside it, its own forks. */
export interface TreeRow<T> {
  row: T
  depth: number
  last: boolean
  /** For each level above it (the first under the roots — first): its line goes on below this row. */
  rails: boolean[]
  /** It has forks of its own (its line goes down to them). */
  kids: boolean
}
/**
 * The rows as a tree of forks: each fork right under the chat it was forked from (when that one is listed), in the
 * list's order; the rest are roots in their place. A loop of forks (never made, but data is data) breaks into roots.
 */
export function forkTree<T>(rows: readonly T[], idOf: (r: T) => string, parentOf: (r: T) => string | undefined): Array<TreeRow<T>> {
  const ids = new Set(rows.map(idOf))
  const kids = new Map<string, T[]>()
  for (const r of rows) {
    const p = parentOf(r)
    if (!p || p === idOf(r) || !ids.has(p)) continue
    const list = kids.get(p)
    if (list) list.push(r)
    else kids.set(p, [r])
  }
  const out: Array<TreeRow<T>> = []
  const seen = new Set<string>()
  const walk = (r: T, depth: number, last: boolean, rails: boolean[]) => {
    const id = idOf(r)
    if (seen.has(id)) return
    seen.add(id)
    const under = (kids.get(id) ?? []).filter((k) => !seen.has(idOf(k)))
    out.push({ row: r, depth, last, rails, kids: under.length > 0 })
    const next = depth > 0 ? [...rails, !last] : []
    under.forEach((k, i) => walk(k, depth + 1, i === under.length - 1, next))
  }
  for (const r of rows) {
    const p = parentOf(r)
    if (!p || p === idOf(r) || !ids.has(p)) walk(r, 0, true, [])
  }
  // (what a loop left unseen — roots in their place)
  for (const r of rows) if (!seen.has(idOf(r))) walk(r, 0, true, [])
  return out
}
