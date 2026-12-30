import type { ValueType } from '../value'

/** A tab of the built-in browser, by its id. */
export const value: ValueType = { title: 'вкладка браузера', example: 't1', picked: true, read: (t) => t.trim() || undefined, show: () => 'вкладка' }
