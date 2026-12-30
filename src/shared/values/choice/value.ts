import type { ValueType } from '../value'

/** One of the variants an action's parameter names (their ids; which there are — the parameter's to check). */
export const value: ValueType = { title: 'вариант', example: 'dark', read: (t) => t.trim() || undefined }
