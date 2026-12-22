/// <reference types="vite/client" />
import type { FeatureSet } from '../../../../shared/agent/featureAi'
import type { BenchTool } from './benchTool'

/**
 * «Инструменты»'s tools, found by the build: every `app/tools/<id>/tool.ts` is one (its `tool`). A folder whose file
 * gives none is a tool left undescribed — `benchToolFiles` says which (the tests fail on it).
 */
const FOUND = import.meta.glob<BenchTool | undefined>('./*/tool.ts', { eager: true, import: 'tool' })
/** Each tool's file and what it gives (none — not described yet). */
export const benchToolFiles = (): ReadonlyArray<readonly [string, BenchTool | undefined]> => Object.entries(FOUND)

export type BenchToolOf = BenchTool & { id: string }
/** The tools, in their order. */
export const BENCH_TOOLS: readonly BenchToolOf[] = Object.entries(FOUND)
  .flatMap(([file, t]) => (t ? [{ ...t, id: file.split('/')[1] }] : []))
  .sort((a, b) => a.order - b.order)

/** The tools as features the agent is told of (each: its tools, or why it is the person's only). */
export const benchFeatures = (): FeatureSet => Object.fromEntries(BENCH_TOOLS.map((t) => [t.id, { label: t.label, ai: t.ai }]))
