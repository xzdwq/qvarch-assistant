import { noteLinkUrl } from '@shared/noteEvents'
import { openUrl } from '../../../lib/links'
import { jiraSite } from '../../../lib/noteEvents'
import { askTask, askWorkTab } from '../../../lib/screenAsk'
import { openPlace } from '../../../lib/views'
import type { ThingView } from '../thingView'

/** The Jira list has it (the open ones of the person's projects). */
const listed = async (key: string): Promise<boolean> => (await window.qa.jiraFind(key, 0, 50)).items.some((i) => i.key === key)

/** A task: in the Jira list; one not there (done, another project's) — in Jira itself; one's own has no screen. */
export const view: ThingView = {
  open: async (key) => {
    if (await listed(key)) {
      askTask.ask(key)
      askWorkTab.ask('jira')
      return openPlace('work')
    }
    const own = (await window.qa.tasks()).some((t) => t.key === key)
    return own || !jiraSite.value ? false : openUrl(noteLinkUrl({ kind: 'jira', key }))
  },
}
