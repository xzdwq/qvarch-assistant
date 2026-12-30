/// <reference types="vite/client" />
import { splitThingId, type ThingHit } from '@shared/things/thing'
import type { ThingView } from '../thingView'

/** The kinds' openers, found by the build: `things/<kind>.ts`, its `view`. */
const FOUND = import.meta.glob<ThingView>(['./*.ts', '!./thingViews.ts'], { eager: true, import: 'view' })
const BY_KIND = new Map(Object.entries(FOUND).map(([file, v]) => [file.slice(2, -3), v]))

export const openThing = (hit: ThingHit): unknown => BY_KIND.get(hit.kind)?.open(splitThingId(hit.id).key, hit)
export const whereOf = (hit: ThingHit): string => BY_KIND.get(hit.kind)?.where?.(splitThingId(hit.id).key, hit) ?? ''
