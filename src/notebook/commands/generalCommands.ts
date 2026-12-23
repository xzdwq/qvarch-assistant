/// <reference types="vite/client" />
import type { GeneralCommand } from './command'

/**
 * The «@» commands that are no block kind's, found by the build: every `general/*.ts` is one (its `command`). A file
 * that gives none is a command left undescribed — `generalCommandFiles` says which (the tests fail on it).
 */
const FOUND = import.meta.glob<GeneralCommand | undefined>('./general/*.ts', { eager: true, import: 'command' })
/** Each command file and what it gives (none — the file gives no `command`). */
export const generalCommandFiles = (): ReadonlyArray<readonly [string, GeneralCommand | undefined]> => Object.entries(FOUND)

export const GENERAL_COMMANDS: readonly GeneralCommand[] = Object.values(FOUND).filter((c): c is GeneralCommand => !!c)
