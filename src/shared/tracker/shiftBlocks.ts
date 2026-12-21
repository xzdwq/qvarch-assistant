import { hhmm } from './freeSlots'
import { layoutLanes } from '../timeline'
import type { Entry, Ms } from '../types'

/**
 * Blocks moved together by some minutes («push the rest»): each stays in its lane (the main timeline is 0, the
 * parallel ones 1, 2…); a block whose time is real — an Outlook meeting, a detected call, a recording going on — stays
 * put, and a moved block that would run into a block not moved on its lane stops the whole move (said with which).
 */

/** A block whose time is a fact, not a plan: never moved by a shift. */
export const isFixedTime = (e: Pick<Entry, 'outlook' | 'source' | 'recording'>): boolean => !!e.outlook || e.source === 'detected' || !!e.recording

/** Each block's lane as shown (stored lanes, pushed down where they overlap). */
export function lanesOf(entries: Entry[]): Map<string, number> {
  return new Map([...layoutLanes(entries)].map(([id, v]) => [id, v.lane]))
}
/** A lane in words, numbered as the tools take it (the main one, 0 — none). */
export const laneWord = (lane: number | undefined): string => (lane ? ` · параллельный ряд ${lane}` : '')

export interface ShiftPick {
  /** These blocks; none — every block from `from` on. */
  ids?: readonly string[]
  from?: Ms
  /** Only this lane (with `from`); none — every lane. */
  lane?: number
}

/** The blocks at their new time (in the order to save them: no moved block steps on another one), or why not. */
export function shiftBlocks(entries: Entry[], pick: ShiftPick, minutes: number, day: [Ms, Ms]): { moved: Entry[] } | { error: string } {
  if (!minutes) return { error: 'Сдвиг — ненулевое число минут' }
  const lanes = lanesOf(entries)
  const laneOf = (e: Entry) => lanes.get(e.id) ?? 0
  const ids = pick.ids ? new Set(pick.ids) : undefined
  if (ids) {
    const missing = [...ids].filter((id) => !entries.some((e) => e.id === id))
    if (missing.length) return { error: `Нет плашек: ${missing.join(', ')}` }
    const fixed = entries.filter((e) => ids.has(e.id) && isFixedTime(e))
    if (fixed.length) return { error: `Время этих плашек — факт (встреча Outlook, звонок, запись), их не двигают: ${fixed.map((e) => `«${e.label}»`).join(', ')}` }
  }
  const chosen = entries.filter((e) => (ids ? ids.has(e.id) : !isFixedTime(e) && e.start >= (pick.from ?? -Infinity) && (pick.lane === undefined || laneOf(e) === pick.lane)))
  if (!chosen.length) return { error: 'Двигать нечего: подходящих плашек нет' }
  const d = minutes * 60_000
  const moved = chosen.map((e) => ({ ...e, start: e.start + d, end: e.end + d, lane: laneOf(e) }))
  const out = moved.find((e) => e.start < day[0] || e.end > day[1])
  if (out) return { error: `«${out.label}» уйдёт за пределы дня` }
  const stay = entries.filter((e) => !chosen.includes(e))
  for (const m of moved) {
    const hit = stay.find((s) => laneOf(s) === m.lane && s.start < m.end && m.start < s.end)
    if (hit) return { error: `«${m.label}» на ${hhmm(m.start)}–${hhmm(m.end)}${laneWord(m.lane)} наезжает на «${hit.label}» ${hhmm(hit.start)}–${hhmm(hit.end)} — сдвинь и её (ids), выбери другой ряд или меньший сдвиг` }
  }
  return { moved: moved.sort((a, b) => (d > 0 ? b.start - a.start : a.start - b.start)) }
}
