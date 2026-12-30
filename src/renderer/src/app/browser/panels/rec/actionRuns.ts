import type { ActionRun } from '@shared/actions/action'
import { askBrowserPanel } from '../../../../lib/screenAsk'
import { openPlace } from '../../../../lib/views'

export const runs: Record<string, ActionRun> = {
  async start() {
    await window.qa.browser('rec', true)
    askBrowserPanel.ask('rec')
    openPlace('browser')
    return { said: 'Запросы страниц записываются' }
  },
  async stop() {
    const { count } = await window.qa.browser('rec', false)
    return { said: `Запись запросов остановлена, записано: ${count}` }
  },
}
