import type { Ms } from '../types'

/** A planned block as the day's chain reads it. */
interface PlannedSpan {
  id: string
  start: Ms
  end: Ms
  /** «Запись»: its end follows the clock — no plan to count against. */
  recording?: true
}
/** A call heard on the computer (its end follows the clock while it lasts). */
interface HeardCall {
  start: Ms
  end: Ms
  /** The block made for this call (not a plan of its own). */
  entryId?: string
}

/** A call whose end is this close to now is still going (its end is moved along every little while). */
export const CALL_LIVE_GAP = 2 * 60_000

/** The planned meeting going on now: `left` — till its planned end; `over` — how long it runs past it. */
export type MeetingNow = { id: string; left: Ms } | { id: string; over: Ms }

/**
 * The meeting under way at `now` against its plan: one inside its planned time — how much is left (the one ending
 * first, several at once); else one whose planned end is past while a call that was on in it still goes — how long
 * it runs over. Blocks with no plan of their own (a recording, the block of a call) count for neither.
 */
export function meetingNow(planned: readonly PlannedSpan[], calls: readonly HeardCall[], now: Ms): MeetingNow | undefined {
  const callBlocks = new Set(calls.flatMap((c) => (c.entryId ? [c.entryId] : [])))
  const plans = planned.filter((e) => !e.recording && !callBlocks.has(e.id) && e.end > e.start)
  const going = plans.filter((e) => e.start <= now && now < e.end).sort((a, b) => a.end - b.end)[0]
  if (going) return { id: going.id, left: going.end - now }
  const liveCalls = calls.filter((c) => c.end >= now - CALL_LIVE_GAP)
  const overrun = plans
    .filter((e) => e.end <= now && liveCalls.some((c) => c.start < e.end && c.end > e.end))
    .sort((a, b) => b.end - a.end)[0]
  return overrun && { id: overrun.id, over: now - overrun.end }
}
