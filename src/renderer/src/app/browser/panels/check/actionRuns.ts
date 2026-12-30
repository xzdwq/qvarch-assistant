import type { ActionRun } from '@shared/actions/action'
import { showTab } from '../../../../lib/browser'
import { askBrowserPanel } from '../../../../lib/screenAsk'
import { openPlace } from '../../../../lib/views'

export const runs: Record<string, ActionRun> = {
  async watch({ tab }) {
    if (tab) showTab(String(tab))
    await window.qa.browser('checkSet', { on: true })
    askBrowserPanel.ask('check')
    openPlace('browser')
    return { said: 'Проверка следит за страницами', ...(tab ? { value: tab } : {}) }
  },
  async stop() {
    await window.qa.browser('checkSet', { on: false })
    return { said: 'Проверка больше не следит' }
  },
}
