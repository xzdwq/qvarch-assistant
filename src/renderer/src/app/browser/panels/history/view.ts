import HistoryPanel from '../../HistoryPanel.vue'
import type { PanelView } from '../panelView'

/** Its panel in the side of the browser. */
export const view: PanelView = {
  is: HistoryPanel,
  fill: 'grow',
}
