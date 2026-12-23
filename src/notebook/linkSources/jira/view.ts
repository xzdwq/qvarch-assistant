import { jiraLink } from '@shared/noteEvents'
import type { LinkSourceView } from '../linkSource'

/** The tasks Jira finds for the query (Jira not connected — it fails, and the group is not shown). */
export const view: LinkSourceView = {
  async find(query, limit) {
    const r = await window.qa.jiraFind(query.trim(), 0, limit, 'pick')
    return r.items.map((t) => ({ label: `${t.key} ${t.summary}`, detail: t.status, item: jiraLink(t.key, t.summary) }))
  },
}
