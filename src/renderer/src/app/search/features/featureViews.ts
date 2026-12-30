/// <reference types="vite/client" />
import { splitThingId } from '@shared/things/thing'

/** How a function of a kind opens in the window, by its module's id (`features/<kind>/view.ts`, its `open`). */
export type OpenFeature = (id: string) => void
const FOUND = import.meta.glob<OpenFeature>('./*/view.ts', { eager: true, import: 'open' })
const BY_KIND = new Map(Object.entries(FOUND).map(([file, open]) => [file.split('/')[1], open]))

/** A function opened by its id in the search (`panel:check`). */
export function openFeature(id: string): void {
  const { kind, key } = splitThingId(id)
  BY_KIND.get(kind)?.(key)
}
