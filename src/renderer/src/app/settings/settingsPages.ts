/// <reference types="vite/client" />
import type { FeatureSet } from '../../../../shared/agent/featureAi'
import type { SettingsPage } from './settingsPage'

/**
 * The settings' sections, found by the build: every `pages/<id>/page.ts` is one (its `page`). A folder whose file gives
 * none is a section left undescribed — `settingsPageFiles` says which (the tests fail on it).
 */
const FOUND = import.meta.glob<SettingsPage | undefined>('./pages/*/page.ts', { eager: true, import: 'page' })
const idOf = (file: string): string => file.split('/')[2]
/** Each section's file, its folder's id and what it gives (none — not described yet). */
export const settingsPageFiles = (): ReadonlyArray<{ file: string; id: string; page: SettingsPage | undefined }> =>
  Object.entries(FOUND).map(([file, page]) => ({ file, id: idOf(file), page }))

export type SettingsPageOf = SettingsPage & { id: string }
/** The sections, in the sidebar's order. */
export const SETTINGS_PAGES: readonly SettingsPageOf[] = Object.entries(FOUND)
  .flatMap(([file, p]) => (p ? [{ ...p, id: idOf(file) }] : []))
  .sort((a, b) => a.order - b.order)

/** A section by its id (none — no such section). */
export const settingsPageOf = (id: string): SettingsPageOf | undefined => SETTINGS_PAGES.find((p) => p.id === id)

/** The sections as features the agent is told of (each: why the person alone sets it). */
export const settingsFeatures = (): FeatureSet => Object.fromEntries(SETTINGS_PAGES.map((p) => [p.id, { label: p.label, ai: p.ai }]))
