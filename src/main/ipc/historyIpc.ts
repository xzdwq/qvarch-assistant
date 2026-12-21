import { dayKeyTotals, sumTotals } from '../../shared/board'
import { DayMemo } from '../../shared/tracker/dayMemo'
import { dayEventRefs, type EventRef } from '../../shared/noteEvents'
import { clipEntries, dayKey } from '../../shared/timeline'
import type { AppContext } from '../app/appContext'
import type { Activity } from '../tracker/activity'
import { handle } from './router'

/** Reading the history: events of every day, ranges of days, the task calendar, time per task, search, live activity. */
export function registerHistoryIpc(app: AppContext, activity: Activity): void {
  const { store } = app
  // every event of every day, light (the notebook's «@» list and its chips)
  handle('eventsIndex', () => {
    const out: EventRef[] = []
    for (const day of store.listDays()) {
      const d = store.peek(day)
      if (d) out.push(...dayEventRefs(day, d.entries))
    }
    return out
  })
  handle('rangeDays', (_e, from, to) =>
    store
      .listDays()
      .filter((d) => d >= from && d <= to)
      .flatMap((day) => {
        const d = store.peek(day)
        return d ? [{ day, entries: d.entries }] : []
      }),
  )
  /** The task calendar: blocks and notes of the stored days in [from, to] — nothing heavier. */
  handle('calendarRange', (_e, from, to) =>
    store
      .listDays()
      .filter((d) => d >= from && d <= to)
      .map((day) => {
        const d = store.day(day)
        return { day, entries: d.entries, notes: d.notes }
      }),
  )
  // per-day parts of the task totals, worked out again only for a changed day (asked on every day's change)
  const totals = new DayMemo((day) => {
    const d = store.day(day)
    // a day as far as it happened: today's planned (future) blocks are not time spent yet
    return dayKeyTotals(day === dayKey(Date.now()) ? { entries: clipEntries(d.entries, Date.now()) } : d)
  })
  const worked = new DayMemo((day) => store.day(day).entries.flatMap((e) => (e.task?.key ? [{ key: e.task.key, at: { day, id: e.id, start: e.start, end: e.end } }] : [])))
  store.onDirty((day) => {
    totals.drop(day)
    worked.drop(day)
  })
  handle('jiraTracked', () => {
    const today = dayKey(Date.now())
    return sumTotals(store.listDays().map((day) => totals.get(day, day === today)))
  })
  /** Every block of every day linked to a task (the planned ones too) — when a task was / will be worked on. */
  handle('jiraWorked', () => {
    const today = dayKey(Date.now())
    const out: Record<string, Array<{ day: string; id: string; start: number; end: number }>> = {}
    for (const day of store.listDays()) for (const { key, at } of worked.get(day, day === today)) (out[key] ??= []).push(at)
    return out
  })
  handle('getCombo', () => activity.currentCombo())
  handle('getPulse', () => activity.recentPulse())
}
