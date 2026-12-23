/// <reference types="vite/client" />
import type { FeatureSet } from '../../../../shared/agent/featureAi'
import type { TermSideTab } from './termSideTab'

/**
 * The terminal's side tabs, found by the build: every `sideTabs/<id>/tab.ts` is one (its `tab`; its folder names it).
 * There is no list of ids elsewhere. A file that gives none is said by `termSideTabFiles` (the tests fail).
 */
const FOUND = import.meta.glob<TermSideTab | undefined>('./sideTabs/*/tab.ts', { eager: true, import: 'tab' })
const idOf = (file: string): string => file.split('/')[2]
/** Each tab's file, its folder's id and what it gives (none — not described yet). */
export const termSideTabFiles = (): ReadonlyArray<{ file: string; id: string; tab: TermSideTab | undefined }> =>
  Object.entries(FOUND).map(([file, tab]) => ({ file, id: idOf(file), tab }))

/** A side tab's id: its folder's name. */
export type SideTab = string
export type TermSideTabOf = TermSideTab & { id: SideTab }
/** The tabs, in the row's order. */
export const TERM_SIDE_TABS: readonly TermSideTabOf[] = Object.entries(FOUND)
  .flatMap(([file, t]) => (t ? [{ ...t, id: idOf(file) }] : []))
  .sort((a, b) => a.order - b.order)

/** There is such a tab (a remembered choice may name one gone). */
export const isSideTab = (v: unknown): v is SideTab => TERM_SIDE_TABS.some((t) => t.id === v)
/** The tab shown when none was chosen: the one that says so, else the first. */
export const firstSideTab = (): SideTab => (TERM_SIDE_TABS.find((t) => t.opensFirst) ?? TERM_SIDE_TABS[0])?.id ?? ''

/** The tabs as features the agent is told of (each: its tools, or why it is the person's only). */
export const termSideTabFeatures = (): FeatureSet => Object.fromEntries(TERM_SIDE_TABS.map((t) => [t.id, { label: t.label, ai: t.ai }]))
