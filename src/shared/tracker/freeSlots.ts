import type { Entry, Ms } from '../types'

/** A free piece shorter than this is not worth a block. */
export const MIN_PIECE_MS = 5 * 60_000

type Span = { start: Ms; end: Ms }

/** Local `HH:MM` of a moment. */
export const hhmm = (t: Ms): string => {
  const d = new Date(t)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** The busy blocks within [from, to), merged and sorted (touching edges are not overlaps). */
function busyWithin(entries: readonly Pick<Entry, 'start' | 'end'>[], from: Ms, to: Ms): Span[] {
  const cut = entries
    .filter((e) => e.end > from && e.start < to && e.end > e.start)
    .map((e) => ({ start: Math.max(e.start, from), end: Math.min(e.end, to) }))
    .sort((a, b) => a.start - b.start)
  const out: Span[] = []
  for (const s of cut) {
    const last = out[out.length - 1]
    if (last && s.start < last.end) last.end = Math.max(last.end, s.end)
    else out.push({ ...s })
  }
  return out
}

/** The free pieces of [from, to) among the day's blocks (every lane busy alike), each at least MIN_PIECE_MS. */
export function freeSlots(entries: readonly Pick<Entry, 'start' | 'end'>[], from: Ms, to: Ms): Span[] {
  const out: Span[] = []
  let at = from
  for (const b of busyWithin(entries, from, to)) {
    if (b.start - at >= MIN_PIECE_MS) out.push({ start: at, end: b.start })
    at = Math.max(at, b.end)
  }
  if (to - at >= MIN_PIECE_MS) out.push({ start: at, end: to })
  return out
}

/** Whether [start, end) lies in one local day (ending at midnight exactly is still the day it began). */
function oneDay(start: Ms, end: Ms): boolean {
  const a = new Date(start)
  const b = new Date(end - 1)
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

/**
 * A block asked for [start, end): the free pieces of it (the busy time is kept, never overwritten), or why it cannot
 * be placed — with the busy blocks, so the caller can pick another time.
 */
export function placeBlock(entries: readonly Pick<Entry, 'start' | 'end'>[], start: Ms, end: Ms): { pieces: Span[] } | { error: string } {
  if (!(end > start)) return { error: 'Конец плашки должен быть позже начала' }
  if (!oneDay(start, end)) return { error: 'Плашка в пределах одного дня' }
  const pieces = freeSlots(entries, start, end)
  if (pieces.length) return { pieces }
  // (the blocks as they are, not cut to the interval asked)
  const busy = busyWithin(entries, -Infinity, Infinity).filter((b) => b.end > start && b.start < end)
  const said = busy.map((b) => `${hhmm(b.start)}–${hhmm(b.end)}`).join(', ')
  return { error: `Время занято: ${said || 'свободных кусков не короче 5 мин нет'}` }
}
