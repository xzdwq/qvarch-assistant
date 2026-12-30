import { openPlace } from '../../../../lib/views'
import type { OpenFeature } from '../featureViews'

/** A tool of «Инструменты». */
export const open: OpenFeature = (id) => openPlace(id)
