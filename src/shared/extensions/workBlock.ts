import { dayEnd, dayKey, MINUTE } from '../timeline'
import { parseDayKey, parseDayTime } from '../tracker/aiBlocks'
import type { Entry, Ms } from '../types'
import { DURATION_MIN, taskRefOf } from './extForm'

const START_STEP = 5 * MINUTE
const textOf = (v: unknown, max: number): string => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '')

/**
 * A block of time as an extension adds it (`ext.app.work.add`): its word checked; the day — today, the start — now
 * (down to 5 minutes), the title — its task's. It is the person's own block, not the AI's draft.
 */
export function workBlock(raw: unknown, now: Ms, isKind: (id: string) => boolean, titleOf: (key: string) => string | undefined): { day: string; entry: Omit<Entry, 'id'> } {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const minutes = typeof r.minutes === 'number' ? Math.round(r.minutes) : NaN
  if (!(minutes >= DURATION_MIN)) throw new Error(`work.add: minutes — число минут, не меньше ${DURATION_MIN}`)
  const given = taskRefOf(r.task)
  const task = given && { key: given.key, summary: given.summary || titleOf(given.key) || given.key }
  const label = textOf(r.label, 300) || task?.summary
  if (!label) throw new Error('work.add: нужно task или label')
  const kind = textOf(r.kind, 100) || 'task'
  if (!isKind(kind)) throw new Error(`work.add: нет вида работы «${kind}»`)
  const day = textOf(r.day, 20) ? parseDayKey(textOf(r.day, 20)) : dayKey(now)
  const at = textOf(r.start, 10)
  // (another day with no time — the same time of that day)
  const nowDown = new Date(Math.floor(now / START_STEP) * START_STEP)
  const start = parseDayTime(day, at || `${nowDown.getHours()}:${String(nowDown.getMinutes()).padStart(2, '0')}`)
  const end = start + minutes * MINUTE
  if (end > dayEnd(day)) throw new Error('work.add: запись не помещается до конца дня — уменьшите длительность или начало')
  const description = textOf(r.description, 10_000)
  return { day, entry: { start, end, kind, label, source: 'manual', ...(description ? { description } : {}), ...(task ? { task } : {}) } }
}
