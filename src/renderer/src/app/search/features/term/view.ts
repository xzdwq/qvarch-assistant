import { askTermTab } from '../../../../lib/screenAsk'
import { openPlace } from '../../../../lib/views'
import type { OpenFeature } from '../featureViews'

/** A tab of the terminal's side panel. */
export const open: OpenFeature = (id) => {
  askTermTab.ask(id)
  openPlace('terminal')
}
