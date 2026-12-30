import { openNote } from '../../../lib/mentions'
import { folderOf, type ThingView } from '../thingView'

/** A board of the notebook. */
export const view: ThingView = { open: openNote, where: folderOf }
