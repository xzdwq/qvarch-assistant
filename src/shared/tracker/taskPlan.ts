import { freeSlots, MIN_PIECE_MS } from './freeSlots'
import type { Entry, Ms } from '../types'

/**
 * Tasks taken into a day's work show on its timeline: each one not there yet gets a draft block in the next free piece
 * of the working hours (the lunch and every block kept free; today — from now on), up to a length. The person's time
 * is never touched; a task with no time left is said apart.
 */

/** A block's length by default (minutes). */
export const PLAN_BLOCK_MIN = 60
/** The day's hours when it has no working hours (a day off). */
const OFF_DAY_HOURS: [number, number] = [9, 18]
const STEP_MS = 5 * 60_000

export interface PlanWindow {
  /** The working hours (none — a day off: `OFF_DAY_HOURS`). */
  work?: [Ms, Ms]
  lunch?: [Ms, Ms]
}

/** The span the blocks may take: the working hours; today — not before now (on a 5-minute step). */
export function planSpan(dayStart: Ms, w: PlanWindow, now: Ms): { from: Ms; to: Ms } {
  const [from, to] = w.work ?? [dayStart + OFF_DAY_HOURS[0] * 3_600_000, dayStart + OFF_DAY_HOURS[1] * 3_600_000]
  return { from: Math.max(from, Math.ceil(now / STEP_MS) * STEP_MS), to }
}

/** Where each task's block goes (the tasks already on the day — skipped), and the tasks that found no time. */
export function planTaskBlocks(
  entries: readonly Pick<Entry, 'start' | 'end' | 'task'>[],
  keys: readonly string[],
  span: { from: Ms; to: Ms },
  lunch: [Ms, Ms] | undefined,
  minutes = PLAN_BLOCK_MIN,
): { placed: Array<{ key: string; start: Ms; end: Ms }>; noTime: string[] } {
  const onDay = new Set(entries.map((e) => e.task?.key).filter(Boolean))
  const busy: Array<Pick<Entry, 'start' | 'end'>> = [...entries, ...(lunch ? [{ start: lunch[0], end: lunch[1] }] : [])]
  const placed: Array<{ key: string; start: Ms; end: Ms }> = []
  const noTime: string[] = []
  const len = Math.max(MIN_PIECE_MS, minutes * 60_000)
  for (const key of keys) {
    if (onDay.has(key)) continue
    onDay.add(key)
    const slot = span.to > span.from ? freeSlots(busy, span.from, span.to)[0] : undefined
    if (!slot) {
      noTime.push(key)
      continue
    }
    const b = { key, start: slot.start, end: Math.min(slot.end, slot.start + len) }
    placed.push(b)
    busy.push(b)
  }
  return { placed, noTime }
}
