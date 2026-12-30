import { askHttpPart } from '../../../../lib/screenAsk'
import { openPlace } from '../../../../lib/views'
import type { OpenFeature } from '../featureViews'

/** A part of the HTTP section, on the request open there. */
export const open: OpenFeature = (id) => {
  askHttpPart.ask(id)
  openPlace('http')
}
