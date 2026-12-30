import type { ActionRun } from '@shared/actions/action'

export const runs: Record<string, ActionRun> = {
  async sync() {
    const was = await window.qa.jiraState()
    if (!was.connected) throw new Error('Jira не подключён: Настройки → Jira')
    await window.qa.jiraSync()
    const { error, syncedAt } = await window.qa.jiraState()
    if (error) throw new Error(error)
    if (syncedAt === was.syncedAt) throw new Error('задачи не запрошены — проверьте ключи проектов: Настройки → Jira')
    return { said: 'Jira: обновлено' }
  },
}
