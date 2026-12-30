import type { ActionRun } from '@shared/actions/action'
import { dockOn, toggleDock } from '../../lib/termDock'
import { addTab, termLayout } from '../../lib/terminal'
import { openPlace } from '../../lib/views'

export const runs: Record<string, ActionRun> = {
  async newShell() {
    const { id } = await window.qa.termCreate()
    // (the list may have come first: its tab is picked where it is)
    const pane = termLayout.panes.findIndex((p) => p.tabs.includes(id))
    addTab(pane < 0 ? termLayout.cur : pane, id)
    openPlace('terminal')
    return { said: 'Открыт новый терминал' }
  },
  dock() {
    toggleDock()
    return { said: dockOn.value ? 'Терминал показан снизу' : 'Терминал снизу скрыт' }
  },
}
