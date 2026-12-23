/// <reference types="vite/client" />
import type { BlockKind, BlockSpec, RunnableBlockSpec, RunnableKind } from '../domain/blockSpec'

/**
 * The note's block kinds — only the ones found by the build: every `<kind>/spec.ts` is one (its `spec`; its folder
 * names its kind). There is no list of kinds anywhere else: a folder added is a kind, a folder gone is none. Pure —
 * the main process and tests use it too.
 */
const FOUND = import.meta.glob<BlockSpec | undefined>('./*/spec.ts', { eager: true, import: 'spec' })
/** Each spec file and what it gives (none — the file gives no `spec`; tests fail on it). */
export const blockSpecFiles = (): ReadonlyArray<readonly [string, BlockSpec | undefined]> => Object.entries(FOUND)

/** A kind's place among the others: its first «@» command's in the menu (one with none — after them). */
const placeOf = (s: BlockSpec) => s.commands?.[0]?.order ?? Number.MAX_SAFE_INTEGER

/** Every spec, in the «@» menu's order. */
export const ALL_BLOCK_SPECS: readonly BlockSpec[] = Object.values(FOUND)
  .filter((s): s is BlockSpec => !!s)
  .sort((a, b) => placeOf(a) - placeOf(b) || a.kind.localeCompare(b.kind))

const BY_KIND = new Map<BlockKind, BlockSpec>()
for (const s of ALL_BLOCK_SPECS) {
  if (BY_KIND.has(s.kind)) throw new Error(`blocks: two specs of «${s.kind}»`)
  BY_KIND.set(s.kind, s)
}

/** The kinds there are. */
export const BLOCK_KINDS: readonly BlockKind[] = ALL_BLOCK_SPECS.map((s) => s.kind)
export const isBlockKind = (kind: string): boolean => BY_KIND.has(kind)

/** A kind's spec (a kind not found — an error: kinds come from the text's detectors, i.e. from these specs). */
export function blockSpec(kind: BlockKind): BlockSpec {
  const s = BY_KIND.get(kind)
  if (!s) throw new Error(`blocks: no kind «${kind}»`)
  return s
}

/** The kind runs (its spec is a RunnableBlockSpec). */
export const isRunnableKind = (kind: BlockKind): kind is RunnableKind => !!BY_KIND.get(kind)?.runnable
/** The kinds that run. */
export const RUNNABLE_KINDS: readonly RunnableKind[] = BLOCK_KINDS.filter(isRunnableKind)
/** A runnable kind's spec (with its run traits: serialInLoop, test). */
export const runnableSpec = (kind: RunnableKind): RunnableBlockSpec<RunnableKind> => blockSpec(kind) as RunnableBlockSpec<RunnableKind>
/** A kind named in code that must run (a test's, a tool's): checked. */
export function runnableKind(kind: BlockKind): RunnableKind {
  if (!isRunnableKind(kind)) throw new Error(`blocks: «${kind}» does not run`)
  return kind
}

export type { BlockKind, RunnableKind }
