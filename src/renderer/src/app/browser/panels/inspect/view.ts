import InspectPanel from '../../inspect/InspectPanel.vue'
import type { PanelView } from '../panelView'

/** Its panel in the side of the browser. */
export const view: PanelView = {
  is: InspectPanel,
  fill: 'side',
  bind: (v) => ({ tabId: v.tabs.curId.value }),
  mark: (v) => (v.tabs.byId(v.tabs.curId.value)?.inspect ? 'live' : undefined),
}
