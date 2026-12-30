/// <reference types="vite/client" />
import type { ActionValue, ValueType } from './value'

/** The types of values, found by the build: every `values/<type>/value.ts` is one (its `value`). */
const FOUND = import.meta.glob<ValueType>('./*/value.ts', { eager: true, import: 'value' })
export const VALUE_TYPES: ReadonlyArray<ValueType & { id: string }> = Object.entries(FOUND).map(([file, t]) => ({ ...t, id: file.split('/').at(-2) ?? '' }))

const BY_ID = new Map(VALUE_TYPES.map((t) => [t.id, t]))
export const isValueType = (id: string): boolean => BY_ID.has(id)
export function valueType(id: string): ValueType & { id: string } {
  const t = BY_ID.get(id)
  if (!t) throw new Error(`Нет типа значения «${id}» (shared/values/${id}/value.ts)`)
  return t
}
export const showValue = (type: string, value: ActionValue): string => valueType(type).show?.(value) ?? String(value)
/** The type of the things of a kind (none — no action takes them). */
export const typeOfThing = (kind: string): string | undefined => VALUE_TYPES.find((t) => t.thing === kind)?.id

/** A value found in a query, and the words left of it. */
export interface SpottedValue {
  type: string
  value: ActionValue
  rest: string
}
/** The value a whole query is. */
export function wholeValue(text: string): SpottedValue | undefined {
  const t = VALUE_TYPES.find((x) => x.whole?.(text))
  const value = t?.read(text)
  return t && value !== undefined ? { type: t.id, value, rest: '' } : undefined
}
/** The first word of a query that is a value by itself. */
export function spotValue(text: string): SpottedValue | undefined {
  const words = text.split(/\s+/).filter(Boolean)
  for (const [i, word] of words.entries())
    for (const t of VALUE_TYPES) {
      const value = t.spotted ? t.read(word) : undefined
      if (value !== undefined) return { type: t.id, value, rest: words.filter((_, j) => j !== i).join(' ') }
    }
  return undefined
}
