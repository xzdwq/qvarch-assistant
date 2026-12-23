import type { WorkTab } from '../../workTab'

/** «Jira» of «Моя работа»: задачи Jira и свои задачи. */
export const tab: WorkTab = {
  order: 50,
  label: 'Jira',
  ai: { tools: ['task_list', 'task_add', 'task_edit', 'jira_issue'] },
}
