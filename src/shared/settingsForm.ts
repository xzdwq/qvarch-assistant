import type { PublicSettings, SettingsPatch, UiPrefs } from './types'
import { isProductive } from './kinds'
import { jiraSiteUrl, projectKeys } from './jira'
import { DEFAULT_UI } from './ui'
import { DEFAULT_ACTIVITY_LOG } from './tracker/activity'
import { cleanDictationLanguages, cleanDictationRules } from './voice/dictationRules'
import { dictationHotkeyOr } from './voice/hotkey'
import { speechLanguageOr } from './voice/speechModels'

/** The settings screen's form, from the saved settings (what «Сохранить» keeps; some fields apply at once). */
export function settingsFormFrom(s: PublicSettings) {
  return {
    schedule: { ...s.schedule },
    // every kind gets an explicit productive flag in the form (break/lunch default to false)
    kinds: s.kinds.map((k) => ({ ...k, productive: isProductive(s.kinds, k.id) })),
    captureTitles: s.captureTitles,
    countKeys: s.countKeys,
    activityLog: { ...DEFAULT_ACTIVITY_LOG, ...s.activityLog },
    pillOpacity: Math.round((s.island.opacity ?? 1) * 100),
    jiraClientId: s.jira.clientId ?? '',
    jiraSite: s.jira.site ?? '',
    jiraProjects: s.jira.projects.join(', '),
    /** Typed to replace the stored one; it goes to the encrypted store, never into the settings. */
    jiraSecret: '',
    voiceEnabled: s.voice.enabled,
    autoTranscribe: s.voice.autoTranscribe,
    voiceModel: s.voice.model,
    micId: s.voice.micId ?? '',
    voiceLanguage: speechLanguageOr(s.voice.language),
    dictationHotkey: dictationHotkeyOr(s.voice.hotkey),
    dictationRules: cleanDictationRules(s.voice.rules),
    dictationLanguages: cleanDictationLanguages(s.voice.languages),
    jiraSyncMin: s.jira.syncMin ?? 10,
    idleMin: Math.round(s.idleThresholdSec / 60),
    sampleSec: s.sampleIntervalMs / 1000,
    autoStart: s.autoStart,
    env: s.env,
  }
}
export type SettingsForm = ReturnType<typeof settingsFormFrom>

/** The speech settings of the form (they apply at once). */
export const voicePatchFrom = (f: SettingsForm): NonNullable<SettingsPatch['voice']> => ({
  enabled: f.voiceEnabled,
  autoTranscribe: f.autoTranscribe,
  model: f.voiceModel,
  micId: f.micId,
  language: f.voiceLanguage,
  hotkey: f.dictationHotkey,
  rules: cleanDictationRules(f.dictationRules),
  languages: cleanDictationLanguages(f.dictationLanguages),
})

/** What «Сохранить» sends: the form as settings (empty kinds dropped, minimums kept; no secret). */
export function settingsPatchFrom(f: SettingsForm): SettingsPatch {
  return {
    schedule: { ...f.schedule },
    kinds: f.kinds.filter((k) => k.label.trim()).map((k) => ({ ...k, label: k.label.trim() })),
    idleThresholdSec: Math.max(1, f.idleMin) * 60,
    sampleIntervalMs: Math.max(1, f.sampleSec) * 1000,
    autoStart: f.autoStart,
    env: f.env,
    captureTitles: f.captureTitles,
    countKeys: f.countKeys,
    activityLog: { ...f.activityLog },
    island: { opacity: f.pillOpacity / 100 },
    jira: { clientId: f.jiraClientId.trim() || undefined, site: jiraSiteUrl(f.jiraSite), projects: projectKeys(f.jiraProjects), syncMin: f.jiraSyncMin },
    voice: voicePatchFrom(f),
  }
}

export type UiPreset = 'full' | 'minimal'
/** The interface presets: everything, or only what is needed day to day (the timeline, the look and the menu stay). */
const UI_PRESETS: Record<UiPreset, (ui: UiPrefs) => UiPrefs> = {
  full: (ui) => ({ ...DEFAULT_UI, timeline: { ...ui.timeline }, theme: ui.theme, menu: ui.menu }),
  minimal: (ui) => ({
    pill: { app: true, date: false, combo: false, wave: false, chips: true, stats: false },
    dock: { orb: true, time: true, next: true, wave: false },
    island: { date: false, wave: false, totals: true },
    timeline: { ...ui.timeline },
    theme: ui.theme,
    menu: ui.menu,
  }),
}
export const uiPresetPrefs = (p: UiPreset, ui: UiPrefs): UiPrefs => UI_PRESETS[p](ui)
