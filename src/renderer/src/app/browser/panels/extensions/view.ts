import ExtensionsPanel from '../../extensions/ExtensionsPanel.vue'
import type { PanelView } from '../panelView'

/** Its panel in the side of the browser. */
export const view: PanelView = {
  is: ExtensionsPanel,
  fill: 'side',
  bind: (v) => ({ url: v.tabs.byId(v.tabs.curId.value)?.url, tabId: v.tabs.curId.value }),
}
