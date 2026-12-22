import PasswordsPanel from '../../PasswordsPanel.vue'
import type { PanelView } from '../panelView'

/** Its panel in the side of the browser. */
export const view: PanelView = {
  is: PasswordsPanel,
  fill: 'grow',
}
