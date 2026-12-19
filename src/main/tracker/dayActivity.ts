import { dayEnd, dayStart } from '../../shared/timeline'
import type { ActivityEvent } from '../../shared/tracker/activity'
import type { AppContext } from '../app/appContext'
import { savedVisits } from '../browser/browserStore'

const hostOf = (url: string) => {
  try {
    return new URL(url).host || url
  } catch {
    return url
  }
}

/**
 * A day's activity from every source: what the log wrote down, the sites opened (the browser's history), the
 * meetings (Outlook's blocks). Nothing is copied: the history and the blocks are read where they are.
 */
export function dayActivity(app: AppContext, day: string): ActivityEvent[] {
  const from = dayStart(day)
  const to = dayEnd(day)
  const visits = (app.browser?.store.visits() ?? savedVisits(app.store.root)).filter((v) => v.at >= from && v.at < to)
  const sites: ActivityEvent[] = visits.map((v) => ({ at: v.at, source: 'site', title: v.title.trim() || hostOf(v.url), ref: v.url }))
  const calls: ActivityEvent[] = app.store
    .day(day)
    .entries.filter((e) => e.outlook)
    .map((e) => ({ at: e.start, source: 'call', title: e.label }))
  return [...(app.activityLog?.day(day) ?? []), ...sites, ...calls].sort((a, b) => a.at - b.at)
}
