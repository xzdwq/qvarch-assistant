import { openDay } from '../../../lib/views'
import { type ThingView } from '../thingView'

/** A time block: on its day. */
export const view: ThingView = {
  open: (key) => openDay(dayOf(key), key.slice(key.indexOf('/') + 1)),
  where: (key) => dayOf(key).split('-').reverse().join('.'),
}
/** (its key — `<day>/<id>`) */
function dayOf(key: string): string {
  return key.slice(0, key.indexOf('/'))
}
