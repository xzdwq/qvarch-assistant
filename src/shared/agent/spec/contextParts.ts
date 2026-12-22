/// <reference types="vite/client" />
import type { ContextPart } from './part'
import type { Rule } from './rules'

/**
 * The parts of an agent's context, found by the build: every `parts/*.ts` is one (its `part`). A file that gives
 * none is a part left undescribed — `contextPartFiles` says which (the tests fail on it).
 */
const FOUND = import.meta.glob<ContextPart | undefined>('../parts/*.ts', { eager: true, import: 'part' })
/** Each part file and what it gives (none — the file is not a part yet). */
export const contextPartFiles = (): ReadonlyArray<readonly [string, ContextPart | undefined]> => Object.entries(FOUND)

/** The parts, each side in its order. */
export const CONTEXT_PARTS: readonly ContextPart[] = Object.values(FOUND)
  .filter((x): x is ContextPart => !!x)
  .sort((a, b) => a.order - b.order)
/** The parts of a side. */
export const partsOf = (side: ContextPart['side']): ContextPart[] => CONTEXT_PARTS.filter((x) => x.side === side)

/** The rules the parts bring (each about its part). */
export const partRules = (): Rule[] => CONTEXT_PARTS.flatMap((x) => [...(x.rules ?? [])])
