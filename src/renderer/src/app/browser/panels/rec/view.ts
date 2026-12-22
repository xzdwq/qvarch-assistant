import RecordingPanel from '../../RecordingPanel.vue'
import { recItems, recState } from '../../../../lib/browser'
import type { PanelView } from '../panelView'

/** Its panel in the side of the browser. */
export const view: PanelView = {
  is: RecordingPanel,
  mark: () => (recState.value.on ? 'rec' : undefined),
  count: () => recItems.value.length,
}
