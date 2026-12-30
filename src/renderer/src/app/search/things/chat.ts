import { chatUrl } from '@shared/notebook/links'
import { openUrl } from '../../../lib/links'
import { type ThingView } from '../thingView'

/** A chat: in the agents’ panel. */
export const view: ThingView = { open: (room) => openUrl(chatUrl(room)) }
