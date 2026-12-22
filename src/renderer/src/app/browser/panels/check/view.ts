import CheckPanel from '../../../../components/CheckPanel.vue'
import { checkState } from '../../../../lib/browser'
import type { PanelView } from '../panelView'

/** Its panel in the side of the browser. */
export const view: PanelView = {
  is: CheckPanel,
  fill: 'side',
  bind: (v) => ({ tabId: v.tabs.curId.value }),
  mark: () => (checkState.value.settings.on ? 'live' : undefined),
  count: (v) => v.side.checkNew.value,
}
