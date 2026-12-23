/// <reference types="vite/client" />
import type { FeatureSet } from '../../../../../shared/agent/featureAi'
import type { PanelMode } from '../../../../../shared/browser/sidePanel'
import type { BrowserPanel } from './browserPanel'

/**
 * The browser's side panels, found by the build: every `panels/<id>/panel.ts` is one (its `panel`; its folder names
 * it). There is no list of ids elsewhere. A file that gives none is said by `browserPanelFiles` (the tests fail).
 */
const FOUND = import.meta.glob<BrowserPanel | undefined>('./*/panel.ts', { eager: true, import: 'panel' })
const idOf = (file: string): string => file.split('/')[1]
/** Each panel's file, its folder's id and what it gives (none — not described yet). */
export const browserPanelFiles = (): ReadonlyArray<{ file: string; id: string; panel: BrowserPanel | undefined }> =>
  Object.entries(FOUND).map(([file, panel]) => ({ file, id: idOf(file), panel }))

export type BrowserPanelOf = BrowserPanel & { id: PanelMode }
/** The panels, in their order. */
export const BROWSER_PANELS: readonly BrowserPanelOf[] = Object.entries(FOUND)
  .flatMap(([file, p]) => (p ? [{ ...p, id: idOf(file) }] : []))
  .sort((a, b) => a.order - b.order)

/** There is such a panel (an asked id may name one gone). */
export const isPanelMode = (v: unknown): v is PanelMode => typeof v === 'string' && BROWSER_PANELS.some((p) => p.id === v)

/** The panels as features the agent is told of (each: its tools, or why it is the person's only). */
export const panelFeatures = (): FeatureSet => Object.fromEntries(BROWSER_PANELS.map(({ id, order: _o, icon: _i, ...f }) => [id, f]))
