import type { LinkSource } from '../linkSource'

/** The events of «Моя работа»: `[Название](qvarch://event/<day>/<id>)`. */
export const source: LinkSource = { title: 'События', icon: 'calendar', order: 40, link: 'event' }
