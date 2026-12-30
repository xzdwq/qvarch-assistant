import { openPlace } from '../../../../lib/views'
import type { OpenFeature } from '../featureViews'

/** A section, wherever it stands. */
export const open: OpenFeature = (id) => openPlace(id)
