import { ref, shallowRef } from 'vue'
import { withDayEvents, type EventRef } from '@shared/noteEvents'
import type { JiraIssue } from '@shared/jira'
import type { KindDef } from '@shared/types'

/**
 * The events the notebook mentions: every event of every day (one light list from main, read once), kept in step
 * by main's word of each changed day (an event made, renamed, moved or deleted anywhere) — the chips redraw at once.
 * Also the kinds (their icon and colour) and the Jira tasks named in notes.
 */
export const events = shallowRef<EventRef[]>([])
/** Bumped when anything shown on the chips may have changed (they redraw). */
export const eventsTick = ref(0)
let loaded = false
let loading: Promise<EventRef[]> | undefined
// a changed day: its events replaced. Before the list is read (or while it is being read) there is nothing to
// replace — the reading, answered after this word was sent, has the change already.
window.qa.onDayEvents((msg) => {
  if (!loaded || loading) return
  events.value = withDayEvents(events.value, msg)
  eventsTick.value++
})
/** The list (read from main once; it follows the changes from then on). */
export function eventsNow(): Promise<EventRef[]> {
  if (loaded) return Promise.resolve(events.value)
  loading ??= window.qa
    .eventsIndex()
    .then((l) => {
      events.value = l
      loaded = true
      eventsTick.value++
      return l
    })
    .finally(() => (loading = undefined))
  return loading
}
const byKey = new Map<string, EventRef>()
let byKeyOf: EventRef[] | undefined
export function eventOf(day: string, id: string): EventRef | undefined {
  if (byKeyOf !== events.value) {
    byKey.clear()
    for (const e of events.value) byKey.set(`${e.day}/${e.id}`, e)
    byKeyOf = events.value
  }
  return byKey.get(`${day}/${id}`)
}

// ---------- the kinds ----------
const kinds = shallowRef<KindDef[]>([])
void window.qa.getSettings().then((s) => (kinds.value = s.kinds))
window.qa.onSettings((s) => {
  kinds.value = s.kinds
  eventsTick.value++
})
export const kindOf = (id: string) => kinds.value.find((k) => k.id === id)

// ---------- Jira tasks named in notes ----------
const issues = new Map<string, { at: number; issue?: JiraIssue; loading?: boolean }>()
/** A task's state as known (fetched once a minute at most; the chips redraw when it comes). */
export function issueOf(key: string): JiraIssue | undefined {
  const c = issues.get(key)
  if (!c || (!c.loading && Date.now() - c.at > 60_000)) {
    issues.set(key, { at: Date.now(), issue: c?.issue, loading: true })
    void window.qa
      .jiraIssue(key)
      .catch(() => undefined)
      .then((issue) => {
        issues.set(key, { at: Date.now(), issue: issue ?? c?.issue })
        eventsTick.value++
      })
  }
  return issues.get(key)?.issue
}
/** The Jira site's address (for opening a task), when connected. */
export const jiraSite = ref<string>()
void window.qa.jiraState().then((s) => (jiraSite.value = s.siteUrl))
