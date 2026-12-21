import type { DayData, Entry, LocalTask } from './types'
import { unionMs } from './timeline'

/**
 * Tasks across days: a block belongs to a task by its key — a Jira key or an own task's number (Q-12).
 * The same task taken into work on many days is one task; its time adds up (parallel blocks of one task
 * counted once a day). Blocks without a task are grouped by kind + label.
 */
export const blockKey = (e: Pick<Entry, 'kind' | 'label'>): string => `b:${e.kind}:${e.label.trim().toLowerCase()}`
export const cardKey = (e: Pick<Entry, 'kind' | 'label' | 'task'>): string => e.task?.key ?? blockKey(e)

export const OWN_PREFIX = 'Q-'
export const taskNo = (key?: string): number => Number(/^Q-(\d+)$/.exec(key ?? '')?.[1] ?? 0)
/** Own task keys: Q-1, Q-2, … — the next one, never below the last number given out (a deleted task's key stays on its blocks). */
export function nextTaskKey(tasks: Array<Pick<LocalTask, 'key'>>, lastUsed = 0): string {
  const n = Math.max(lastUsed, ...tasks.map((t) => taskNo(t.key)))
  return `${OWN_PREFIX}${n + 1}`
}

/** One day's time per task key (parallel blocks of one task counted once). */
export function dayKeyTotals(d: Pick<DayData, 'entries'>): Record<string, number> {
  const by = new Map<string, Entry[]>()
  for (const e of d.entries) {
    const k = cardKey(e)
    const list = by.get(k)
    if (list) list.push(e)
    else by.set(k, [e])
  }
  const out: Record<string, number> = {}
  for (const [k, list] of by) out[k] = unionMs(list)
  return out
}
/** Totals per key added up (days' totals into one). */
export function sumTotals(parts: Iterable<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of parts) for (const k in p) out[k] = (out[k] ?? 0) + p[k]
  return out
}
/** All-time totals per task key. */
export function keyTotals(days: Array<Pick<DayData, 'entries'>>): Record<string, number> {
  return sumTotals(days.map(dayKeyTotals))
}
