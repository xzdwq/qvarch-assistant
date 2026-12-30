import type { ActionOption } from '../../../../shared/actions/action'

/** How often what is taken from outside (Jira, the calendar) is fetched again, minutes. */
export const SYNC_EVERY: readonly ActionOption[] = [5, 10, 15, 30, 60].map((m) => ({ id: String(m), title: `${m} мин` }))
export const SYNC_DEFAULT = 10
