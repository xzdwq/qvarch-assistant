import type { Entry, Ms } from '../types'

/** A day `YYYY-MM-DD` and a local time `HH:MM` (24:00 — the day's end) as a moment. */
export function parseDayTime(day: string, time: string): Ms {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.trim())
  const date = d && new Date(+d[1], +d[2] - 1, +d[3])
  if (!d || !date || date.getMonth() !== +d[2] - 1 || date.getDate() !== +d[3]) throw new Error(`День — YYYY-MM-DD, а не «${day}»`)
  const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim())
  const h = t ? +t[1] : NaN
  const m = t ? +t[2] : NaN
  if (!t || m > 59 || h > 24 || (h === 24 && m > 0)) throw new Error(`Время — HH:MM, а не «${time}»`)
  return new Date(+d[1], +d[2] - 1, +d[3], h, m).getTime()
}

/** Whether the AI may change a block: its own draft, not yet touched by the person (any save of theirs takes the mark off). */
export const canAiEdit = (e: Pick<Entry, 'source' | 'aiDraft'>): boolean => e.source === 'ai' && e.aiDraft === true
