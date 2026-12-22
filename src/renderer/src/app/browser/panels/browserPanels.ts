/// <reference types="vite/client" />
import type { FeatureSet } from '../../../../../shared/agent/featureAi'
import { isPanelMode, type PanelMode } from '../../../../../shared/browser/sidePanel'
import type { BrowserPanel } from './browserPanel'

/**
 * The browser's side panels, found by the build: every `panels/<id>/panel.ts` is one (its `panel`). A file that gives
 * none, or a folder not among `PANEL_MODES`, is said by `browserPanelFiles` (the tests fail).
 */
const FOUND = import.meta.glob<BrowserPanel | undefined>('./*/panel.ts', { eager: true, import: 'panel' })
const idOf = (file: string): string => file.split('/')[1]
/** Each panel's file, its folder's id and what it gives (none — not described yet). */
export const browserPanelFiles = (): ReadonlyArray<{ file: string; id: string; panel: BrowserPanel | undefined }> =>
  Object.entries(FOUND).map(([file, panel]) => ({ file, id: idOf(file), panel }))

export type BrowserPanelOf = BrowserPanel & { id: PanelMode }
/** The panels, in their order. */
export const BROWSER_PANELS: readonly BrowserPanelOf[] = Object.entries(FOUND)
  .flatMap(([file, p]) => {
    const id = idOf(file)
    return p && isPanelMode(id) ? [{ ...p, id }] : []
  })
  .sort((a, b) => a.order - b.order)

/** The panels as features the agent is told of (each: its tools, or why it is the person's only). */
export const panelFeatures = (): FeatureSet => Object.fromEntries(BROWSER_PANELS.map(({ id, order: _o, icon: _i, ...f }) => [id, f]))
