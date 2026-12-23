import { eventLink, periodText, pickGroups } from '@shared/noteEvents'
import { eventsNow } from '@renderer/lib/noteEvents'
import { todayKey } from '@renderer/lib/today'
import type { LinkSourceView } from '../linkSource'

/** The events the query names: today's first, then the planned, then the earlier ones (as the «@» menu has them). */
export const view: LinkSourceView = {
  async find(query, limit) {
    const now = Date.now()
    const g = pickGroups(await eventsNow(), query, now, todayKey.value, { today: limit, ahead: limit, past: limit })
    return [...g.today, ...g.ahead, ...g.past].slice(0, limit).map((e) => ({ label: e.label || 'событие', detail: periodText(e, now), item: eventLink(e) }))
  },
}
