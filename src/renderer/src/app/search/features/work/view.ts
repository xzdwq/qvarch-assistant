import { askWorkTab } from '../../../../lib/screenAsk'
import { openPlace } from '../../../../lib/views'
import type { OpenFeature } from '../featureViews'

/** A tab of «Моя работа». */
export const open: OpenFeature = (id) => {
  askWorkTab.ask(id)
  openPlace('work')
}
