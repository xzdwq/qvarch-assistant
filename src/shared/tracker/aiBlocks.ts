import type { Entry, Ms } from '../types'

/** A day key `YYYY-MM-DD` of a real date, trimmed; anything else («tomorrow», 2025-02-30) — an error to the caller. */
export function parseDayKey(day: string): string {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.trim())
  const date = d && new Date(+d[1], +d[2] - 1, +d[3])
  if (!d || !date || date.getFullYear() !== +d[1] || date.getMonth() !== +d[2] - 1 || date.getDate() !== +d[3]) throw new Error(`День — YYYY-MM-DD, а не «${day}»`)
  return d[0]
}

/** A day `YYYY-MM-DD` and a local time `HH:MM` (24:00 — the day's end) as a moment. */
export function parseDayTime(day: string, time: string): Ms {
  const [y, mo, dd] = parseDayKey(day).split('-').map(Number)
  const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim())
  const h = t ? +t[1] : NaN
  const m = t ? +t[2] : NaN
  if (!t || m > 59 || h > 24 || (h === 24 && m > 0)) throw new Error(`Время — HH:MM, а не «${time}»`)
  return new Date(y, mo - 1, dd, h, m).getTime()
}

/** A block the AI placed and the person has not touched since (any save of theirs takes the mark off): its changes are cheap. */
export const isAiDraft = (e: Pick<Entry, 'source' | 'aiDraft'>): boolean => e.source === 'ai' && e.aiDraft === true
