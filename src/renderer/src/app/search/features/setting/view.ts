import { askSettingsPage } from '../../../../lib/screenAsk'
import { openPlace } from '../../../../lib/views'
import type { OpenFeature } from '../featureViews'

/** A page of the settings. */
export const open: OpenFeature = (id) => {
  askSettingsPage.ask(id)
  openPlace('settings')
}
