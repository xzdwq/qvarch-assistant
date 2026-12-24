/// <reference types="vite/client" />
import type { AppArea } from './appArea'

/** The app's areas for extensions, found by the build: every `app/<id>.ts` is one (its `area`, its file names it). */
const FOUND = import.meta.glob<AppArea>('./app/*.ts', { eager: true, import: 'area' })
export const appAreas: ReadonlyArray<AppArea & { id: string }> = Object.entries(FOUND)
  .map(([path, area]) => ({ ...area, id: path.replace(/^.*\/|\.ts$/g, '') }))
  .sort((a, b) => a.order - b.order)

export const isAppArea = (id: string): boolean => appAreas.some((a) => a.id === id)

/** Each area's methods (the background's process makes `ext.app` of them). */
export const appMethods = (): Record<string, string[]> => Object.fromEntries(appAreas.map((a) => [a.id, Object.keys(a.methods)]))

/** The help on `ext.app`: every area with its methods. */
export const appHelp = (): string => appAreas.map((a) => `// ${a.id} — ${a.title}: ${a.about}\n${Object.values(a.methods).join('\n')}`).join('\n\n')
