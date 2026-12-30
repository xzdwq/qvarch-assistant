import type { ActionRun } from '@shared/actions/action'

export const runs: Record<string, ActionRun> = {
  async sync() {
    if (!(await window.qa.outlookState()).connected) throw new Error('Outlook не подключён: Настройки → Outlook и Teams')
    await window.qa.outlookSync()
    const { error } = await window.qa.outlookState()
    if (error) throw new Error(error)
    return { said: 'Outlook: обновлено' }
  },
}
