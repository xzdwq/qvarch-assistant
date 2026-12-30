import type { PublicSettings, SettingsPatch, UiPrefs } from './types'
import { isProductive } from './kinds'
import { jiraSiteUrl, projectKeys } from './jira'
import { changedOnly } from './settingsFollow'
import { DEFAULT_UI } from './ui'
import { cleanDictationLanguages, cleanDictationRules } from './voice/dictationRules'
import { dictationHotkeyOr } from './voice/hotkey'

/** The settings screen's form, from the saved settings: what «Сохранить» keeps, what has fields of its own (the simple settings are not here — settings/pages/<page>/settings.ts). */
export function settingsFormFrom(s: PublicSettings) {
  return {
    schedule: { ...s.schedule },
    // every kind gets an explicit productive flag in the form (break/lunch default to false)
    kinds: s.kinds.map((k) => ({ ...k, productive: isProductive(s.kinds, k.id) })),
    jiraClientId: s.jira.clientId ?? '',
    jiraSite: s.jira.site ?? '',
    jiraProjects: s.jira.projects.join(', '),
    /** Typed to replace the stored one; it goes to the encrypted store, never into the settings. */
    jiraSecret: '',
    voiceModel: s.voice.model,
    micId: s.voice.micId ?? '',
    dictationHotkey: dictationHotkeyOr(s.voice.hotkey),
    dictationRules: cleanDictationRules(s.voice.rules),
    dictationLanguages: cleanDictationLanguages(s.voice.languages),
    env: s.env,
  }
}
export type SettingsForm = ReturnType<typeof settingsFormFrom>

/** The speech settings of the form (they apply at once). */
export const voicePatchFrom = (f: SettingsForm): NonNullable<SettingsPatch['voice']> => ({
  model: f.voiceModel,
  micId: f.micId,
  hotkey: f.dictationHotkey,
  rules: cleanDictationRules(f.dictationRules),
  languages: cleanDictationLanguages(f.dictationLanguages),
})

/** What «Сохранить» sends: the form as settings (empty kinds dropped, minimums kept; no secret). */
export function settingsPatchFrom(f: SettingsForm): SettingsPatch {
  return {
    schedule: { ...f.schedule },
    kinds: f.kinds.filter((k) => k.label.trim()).map((k) => ({ ...k, label: k.label.trim() })),
    env: f.env,
    jira: { clientId: f.jiraClientId.trim() || undefined, site: jiraSiteUrl(f.jiraSite), projects: projectKeys(f.jiraProjects) },
    voice: voicePatchFrom(f),
  }
}

/** What of the form differs from what it was filled with, as settings; a field emptied — as `undefined` (a JSON copy would lose it: the old value would stay). */
export const settingsSaved = (f: SettingsForm, was: SettingsForm): SettingsPatch => changedOnly(settingsPatchFrom(f), settingsPatchFrom(was))

/** The interface's sets: only what is needed day to day, or everything (the timeline, the look and the menu stay). */
export const UI_PRESETS = [
  {
    id: 'minimal',
    title: 'Минимальный',
    about: 'только нужное каждый день',
    words: ['минимальный', 'minimal'],
    shows: { pill: { app: true, date: false, combo: false, wave: false, chips: true, stats: false }, dock: { orb: true, time: true, next: true, wave: false }, island: { date: false, wave: false, totals: true } },
  },
  { id: 'full', title: 'Всё показывать', about: 'как после установки', words: ['всё', 'полный', 'full'], shows: { pill: DEFAULT_UI.pill, dock: DEFAULT_UI.dock, island: DEFAULT_UI.island } },
] as const
export type UiPreset = (typeof UI_PRESETS)[number]['id']
export const uiPresetPrefs = (p: UiPreset, ui: UiPrefs): UiPrefs => ({ ...ui, ...structuredClone(UI_PRESETS.find((x) => x.id === p)!.shows) })
