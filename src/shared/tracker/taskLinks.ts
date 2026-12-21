import { isOwnTask } from '../work'
import type { TableLink } from '../tableData/api'

/** A Jira task's address on its site. */
export const jiraIssueUrl = (site: string, key: string): string => `${site.replace(/\/+$/, '')}/browse/${encodeURIComponent(key)}`

/** The columns a task takes in an exported table: its key (a Jira task — a link to it) and its address apart. */
export const TASK_LINK_COLUMNS = [{ name: 'Задача' }, { name: 'Ссылка на задачу' }] as const

/** A task's cells of an exported table: a Jira task (its site known) — a link and its address; else its key alone. */
export function taskCells(task: { key: string } | undefined, site: string | undefined): [string | TableLink, string] {
  if (!task) return ['', '']
  if (!site || isOwnTask(task.key)) return [task.key, '']
  const url = jiraIssueUrl(site, task.key)
  return [{ text: task.key, url }, url]
}
