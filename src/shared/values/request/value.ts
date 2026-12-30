import type { ValueType } from '../value'

/** A request of the HTTP section, by its id. */
export const value: ValueType = { title: 'HTTP-запрос', example: 'r1', thing: 'http', picked: true, read: (t) => t.trim() || undefined, show: () => 'запрос' }
