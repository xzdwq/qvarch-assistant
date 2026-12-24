import type { JiraStatusCategory } from '../../../shared/jira'
import type { LocalTask } from '../../../shared/types'
import { textArg, type AppHost, type AppMethod } from '../appHost'

/** The own tasks' states in the words of the others'. */
const CATEGORY: Record<LocalTask['status'], JiraStatusCategory> = { todo: 'new', progress: 'indeterminate', review: 'indeterminate', done: 'done' }
/** The person's own task (Q-n) by its key. */
const ownTask = (h: AppHost, key: string): LocalTask | undefined => h.tasks().find((t) => t.key?.toUpperCase() === key.toUpperCase())

/** The app's tasks, read only: the person's own and the connected Jira's. */
export const actions = {
  get: async (h, _from, key) => {
    const k = textArg(key, 'ключ задачи', 60).toUpperCase()
    const own = ownTask(h, k)
    if (own) return { key: own.key, summary: own.title, status: own.status, category: CATEGORY[own.status], mine: true }
    return (await h.taskNow(k)) ?? null
  },
  find: (h, _from, text) => h.findIssues(textArg(text, 'текст поиска', 300)).map((i) => ({ key: i.key, summary: i.summary, status: i.status, category: i.category })),
  field: async (h, _from, key, field) => (await h.taskField(textArg(key, 'ключ задачи', 60).toUpperCase(), textArg(field, 'название поля', 200))) ?? null,
} satisfies Record<string, AppMethod>
