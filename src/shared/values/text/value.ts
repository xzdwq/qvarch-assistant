import type { ValueType } from '../value'

/** Any words. */
export const value: ValueType = { title: 'текст', example: 'План релиза', read: (t) => t.trim() || undefined }
