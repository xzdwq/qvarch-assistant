/// <reference types="vite/client" />
import type { LinkSource } from './linkSource'

/**
 * The sources of links to pick from, found by the build: every `linkSources/<id>/source.ts` is one (its `source`).
 * A folder added — its group is in the picker; taken away — gone. A file that gives none — `linkSourceFiles` says
 * which (the tests fail on it).
 */
const FOUND = import.meta.glob<LinkSource | undefined>('./*/source.ts', { eager: true, import: 'source' })
const idOfFile = (file: string) => file.split('/').at(-2) ?? ''

/** Each source file and what it gives (none — the file gives no `source`). */
export const linkSourceFiles = (): ReadonlyArray<readonly [string, LinkSource | undefined]> => Object.entries(FOUND)

/** The sources in their order, each with its id. */
export const LINK_SOURCES: ReadonlyArray<LinkSource & { id: string }> = Object.entries(FOUND)
  .flatMap(([file, s]) => (s ? [{ ...s, id: idOfFile(file) }] : []))
  .sort((a, b) => a.order - b.order)
