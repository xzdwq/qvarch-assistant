import type { ActionRun } from '@shared/actions/action'
import { showValue } from '@shared/values/values'
import { bLayout, placeTab, showTab, tabs } from '../../lib/browser'
import { openPlace } from '../../lib/views'

export const runs: Record<string, ActionRun> = {
  async open({ url }) {
    openPlace('browser')
    const tab = await window.qa.browser('create', String(url))
    placeTab(bLayout.cur, tab.id)
    return { said: `Открыт ${showValue('url', url)}`, value: tab.id }
  },
  showTab({ tab }) {
    const id = String(tab)
    const page = tabs.value.find((t) => t.id === id)
    showTab(id)
    openPlace('browser')
    return { said: `Показана вкладка${page ? ` «${page.title || page.url}»` : ''}`, value: id }
  },
}
