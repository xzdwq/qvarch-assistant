/// <reference types="vite/client" />
import type { ThingKind } from './thing'

/** The kinds of things, found by the build: every `things/<kind>/thing.ts` is one (its `thing`; its folder names it). */
const FOUND = import.meta.glob<ThingKind | undefined>('./*/thing.ts', { eager: true, import: 'thing' })
const idOf = (file: string): string => file.split('/').at(-2) ?? ''
/** Each kind's file and what it gives (none — the tests fail on it). */
export const thingKindFiles = (): ReadonlyArray<readonly [string, ThingKind | undefined]> => Object.entries(FOUND)

export const THING_KINDS: ReadonlyArray<ThingKind & { id: string }> = Object.entries(FOUND)
  .flatMap(([file, k]) => (k ? [{ ...k, id: idOf(file) }] : []))
  .sort((a, b) => a.order - b.order)

const BY_ID = new Map(THING_KINDS.map((k) => [k.id, k]))
export const isThingKind = (id: string): boolean => BY_ID.has(id)
export function thingKind(id: string): ThingKind & { id: string } {
  const k = BY_ID.get(id)
  if (!k) throw new Error(`Нет вида «${id}» (shared/things/${id}/thing.ts)`)
  return k
}
