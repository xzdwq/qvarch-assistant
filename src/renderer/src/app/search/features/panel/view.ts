import { askBrowserPanel } from '../../../../lib/screenAsk'
import { openPlace } from '../../../../lib/views'
import type { OpenFeature } from '../featureViews'

/** A side panel of the browser. */
export const open: OpenFeature = (id) => {
  askBrowserPanel.ask(id)
  openPlace('browser')
}
