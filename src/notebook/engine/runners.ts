/// <reference types="vite/client" />
import { isRunnableKind, type RunnableKind } from '../blocks/specs'
import type { BlockRunner } from './blockRunner'

/**
 * The runners, found by the build: every `blocks/<kind>/run.ts` gives its `runner` (its folder names the kind). A
 * runner of a kind that does not run, or a runnable kind with none, fails here.
 */
const FOUND = import.meta.glob<BlockRunner | undefined>('../blocks/*/run.ts', { eager: true, import: 'runner' })
const kindOfFile = (file: string) => file.split('/').at(-2) ?? ''
const BY_KIND = new Map<string, BlockRunner>()
for (const [file, r] of Object.entries(FOUND)) {
  const kind = kindOfFile(file)
  if (!r) throw new Error(`blocks: ${file} gives no runner`)
  if (!isRunnableKind(kind)) throw new Error(`blocks: «${kind}» has a runner, its spec does not run`)
  BY_KIND.set(kind, r)
}

/** The kinds with a runner. */
export const runnerKinds = (): string[] => [...BY_KIND.keys()]

/** A runnable kind's runner. */
export function runnerOf(kind: RunnableKind): BlockRunner {
  const r = BY_KIND.get(kind)
  if (!r) throw new Error(`blocks: no runner for «${kind}» (blocks/${kind}/run.ts)`)
  return r
}
