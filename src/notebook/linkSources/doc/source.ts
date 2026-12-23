import type { LinkSource } from '../linkSource'

/** The shared notes here: `[Название](qvarch://doc/<id>)` — opens for anyone of its space. */
export const source: LinkSource = { title: 'Общие заметки', icon: 'users', order: 30, link: 'doc' }
