import { Notification } from 'electron'
import type { AppContext } from '../app/appContext'
import { noticeText, tellWaits } from '../app/awayNotice'
import { browserSession } from '../browser/profileSession'
import type { ToolCtx } from '../mcpTools'
import type { AppHost } from './appHost'
import { readLimited } from './readLimited'

const IMAGE_MAX = 20 * 1024 * 1024
const IMAGE_WAIT_MS = 30_000

/** A site's picture taken as the person signed in there sees it, kept in the notebook: its path. */
async function siteImage(app: AppContext, url: string): Promise<string> {
  if (url.startsWith('data:')) return app.vault.fetchImage(url)
  const r = await browserSession().fetch(url, { credentials: 'include', signal: AbortSignal.timeout(IMAGE_WAIT_MS) })
  if (!r.ok) throw new Error(`Картинка не загрузилась: ${r.status}`)
  return app.vault.saveImage(await readLimited(r, IMAGE_MAX))
}

/** The app as the extensions' actions see it (`ext.app`): the services the AI's tools use, and the person asked by `askPerson`. */
export function makeAppHost(app: AppContext, tools: ToolCtx, askPerson: AppHost['askPerson']): AppHost {
  return {
    ui: tools.ui,
    findIssues: tools.findIssues,
    issue: tools.issue,
    tasks: tools.tasks,
    day: tools.day,
    saveEntry: tools.saveEntry,
    kinds: tools.kinds,
    tree: tools.tree,
    askPerson,
    tellAway: (title, body) => tellWaits(app, title, body),
    notify: (title, body) => {
      if (Notification.isSupported()) new Notification({ title, body: noticeText(body) }).show()
    },
    taskNow: (keyOrId) => app.jira.issueNow(keyOrId),
    taskField: (keyOrId, field) => app.jira.fieldNow(keyOrId, field),
    image: (url) => siteImage(app, url),
  }
}
