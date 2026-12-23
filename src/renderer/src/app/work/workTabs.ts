/// <reference types="vite/client" />
import type { FeatureSet } from '../../../../shared/agent/featureAi'
import type { WorkTab } from './workTab'

/**
 * «Моя работа»'s tabs, found by the build: every `tabs/<id>/tab.ts` is one (its `tab`). A folder whose file gives none
 * is a tab left undescribed — `workTabFiles` says which (the tests fail on it).
 */
const FOUND = import.meta.glob<WorkTab | undefined>('./tabs/*/tab.ts', { eager: true, import: 'tab' })
const idOf = (file: string): string => file.split('/')[2]
/** Each tab's file, its folder's id and what it gives (none — not described yet). */
export const workTabFiles = (): ReadonlyArray<{ file: string; id: string; tab: WorkTab | undefined }> =>
  Object.entries(FOUND).map(([file, tab]) => ({ file, id: idOf(file), tab }))

export type WorkTabOf = WorkTab & { id: string }
/** The tabs, in the row's order. */
export const WORK_TABS: readonly WorkTabOf[] = Object.entries(FOUND)
  .flatMap(([file, t]) => (t ? [{ ...t, id: idOf(file) }] : []))
  .sort((a, b) => a.order - b.order)

/** The tabs as features the agent is told of (each: its tools, or why it is the person's only). */
export const workTabFeatures = (): FeatureSet => Object.fromEntries(WORK_TABS.map((t) => [t.id, { label: t.label, ai: t.ai }]))
