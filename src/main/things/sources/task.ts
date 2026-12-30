import type { JiraIssue } from '../../../shared/jira'
import type { LocalTask } from '../../../shared/types'
import { thingId, type Thing } from '../../../shared/things/thing'
import { textEdges } from '../../../notebook/domain/graph/textEdges'
import { wordsOf, type ThingHost, type ThingSource } from '../thingSource'

const ownTask = (t: LocalTask & { key: string }): Thing => ({
  id: thingId('task', t.key),
  title: `${t.key} ${t.title}`,
  words: wordsOf(t.project),
  at: t.created,
  edges: textEdges(t.description),
})
const jiraTask = (i: JiraIssue): Thing => ({
  id: thingId('task', i.key),
  title: `${i.key} ${i.summary}`,
  words: wordsOf(i.project?.name, i.status, ...(i.labels ?? [])),
  at: i.updated ?? 0,
  edges: [...(i.parent ? [{ type: 'links' as const, kind: 'jira' as const, name: i.parent.key, label: i.parent.key, line: 0 }] : []), ...textEdges(i.description)],
})

/** The two places tasks come from, a batch each. */
const PLACES: Record<string, (app: ThingHost) => Thing[]> = {
  own: (app) => app.store.tasks().flatMap((t) => (t.key ? [ownTask({ ...t, key: t.key })] : [])),
  jira: (app) => app.jira.all().map(jiraTask),
}

/** Tasks: one's own and Jira's (as the last sync brought them). */
export const source: ThingSource = {
  batches: () => Object.keys(PLACES),
  read: (app, place) => PLACES[place]?.(app) ?? [],
  watch: (app, changed) => {
    app.store.onTasks(() => changed('own'))
    app.jira.onIssues(() => changed('jira'))
  },
}
