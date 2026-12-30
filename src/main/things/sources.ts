/// <reference types="vite/client" />
import type { ThingSource } from './thingSource'

/** The sources of the app's things, found by the build: `sources/<kind>.ts` gives `source` (its file names its kind). */
const FOUND = import.meta.glob<ThingSource>('./sources/*.ts', { eager: true, import: 'source' })

export const THING_SOURCES: Readonly<Record<string, ThingSource>> = Object.fromEntries(Object.entries(FOUND).map(([file, s]) => [(file.split('/').pop() ?? '').replace(/\.ts$/, ''), s]))
