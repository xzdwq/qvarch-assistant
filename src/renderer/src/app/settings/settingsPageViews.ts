import type { Component } from 'vue'

/** One panel of a settings section: its component and props; how it is kept. */
export interface SettingsPanel {
  component: Component
  props?: Record<string, unknown>
  /** 'always' (the default) — made at once and hidden while another section is open; 'whenOpen' — made only while open (heavy). */
  mount?: 'always' | 'whenOpen'
}
/** A section's screen: its panels top to bottom («Основное» — the schedule on top, the rest below). */
export interface SettingsPageView {
  panels: readonly SettingsPanel[]
}

/** The sections' screens, found by the build (`pages/<id>/view.ts`; every section has one — the tests check it). */
const FOUND = import.meta.glob<SettingsPageView>('./pages/*/view.ts', { eager: true, import: 'view' })
const BY_ID = new Map(Object.entries(FOUND).map(([file, v]) => [file.split('/')[2], v]))

/** A section's panels (none — a section without a screen shows nothing). */
export const settingsPanelsOf = (id: string): readonly SettingsPanel[] => BY_ID.get(id)?.panels ?? []
