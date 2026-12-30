import { computed, inject, provide, reactive, ref, watch, type ComputedRef, type InjectionKey, type Ref } from 'vue'
import type { PublicSettings, UiPrefs } from '@shared/types'
import { settingsFormFrom, settingsSaved, type SettingsForm } from '@shared/settingsForm'
import { changedOnly, followed } from '@shared/settingsFollow'
import { askSettingsPage } from '../../lib/screenAsk'
import type { AppSettings, AppSettingsPatch } from './settingField'
import { saveSettings, withStores } from './settingStores'
import { SETTINGS_PAGES, settingsPageOf } from './settingsPages'

const CATEGORY_KEY = 'qa.settingsCat'
/** The section open last time (the first one when unknown — gone since, say). */
function readSettingsCategory(): string {
  const first = SETTINGS_PAGES[0]?.id ?? ''
  try {
    const v = localStorage.getItem(CATEGORY_KEY)
    return v && settingsPageOf(v) ? v : first
  } catch {
    return first
  }
}
/** Remembers the open section for the next time. */
function rememberSettingsCategory(id: string): void {
  try {
    localStorage.setItem(CATEGORY_KEY, id)
  } catch {
    // not remembered — fine
  }
}

/** What every settings section shares: the form, the interface prefs, the open section and the ways to keep them. */
export interface SettingsContext {
  /** The settings the screen opened with (a section with a form of its own starts it from them). */
  initial: PublicSettings
  /** The settings as they are now, wherever they were changed (with what is kept apart from them). */
  now: ComputedRef<AppSettings>
  f: SettingsForm
  /** What the interface shows — applied at once, every window follows. */
  ui: UiPrefs
  /** The open section (its module's id — app/settings/pages/<id>). */
  cat: Ref<string>
  saved: Ref<boolean>
  saveError: Ref<string>
  /** Keeps the whole form (and a newly typed Jira secret). */
  save: () => Promise<void>
  /** Applies a part of the settings at once. */
  apply: (patch: AppSettingsPatch) => Promise<void>
  applyUi: () => Promise<void>
}
const SETTINGS_CONTEXT: InjectionKey<SettingsContext> = Symbol('settings')

/** Plain data (the forms are reactive: their nested lists are proxies, which IPC cannot clone). */
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** The settings screen's shared state, made by the screen and given to its sections; it follows `settings` as they change elsewhere. */
export function provideSettingsContext(settings: () => PublicSettings, onChanged: (s: PublicSettings) => void): SettingsContext {
  const initial = settings()
  const f = reactive(settingsFormFrom(initial))
  const ui = reactive<UiPrefs>(plain(initial.ui))
  /** What the forms were last filled from (the interface — or last sent): only what differs from it is the person's own change. */
  let wasForm = plain(settingsFormFrom(initial))
  let wasUi = plain(initial.ui)
  watch(settings, (s) => {
    const form = plain(settingsFormFrom(s))
    Object.assign(f, followed(plain(f), wasForm, form))
    Object.assign(ui, followed(plain(ui), wasUi, s.ui))
    wasForm = form
    wasUi = plain(s.ui)
  })
  const cat = ref(readSettingsCategory())
  watch(cat, (v) => rememberSettingsCategory(v))
  askSettingsPage.taken((id) => (cat.value = id))
  const saved = ref(false)
  const saveError = ref('')

  async function apply(patch: AppSettingsPatch): Promise<void> {
    const s = await saveSettings(patch)
    if (s) onChanged(s)
  }
  async function applyUi(): Promise<void> {
    const next = plain(ui)
    const patch = changedOnly(next, wasUi)
    wasUi = next
    await apply({ ui: patch })
  }
  async function save(): Promise<void> {
    try {
      const s = await window.qa.updateSettings(settingsSaved(plain(f), wasForm))
      // the secret goes to the encrypted store, never into settings.json
      if (f.jiraSecret.trim()) {
        await window.qa.jiraSetSecret(f.jiraSecret)
        f.jiraSecret = ''
      }
      onChanged(s)
      saveError.value = ''
      saved.value = true
      setTimeout(() => (saved.value = false), 2000)
    } catch (e) {
      saveError.value = e instanceof Error ? e.message : String(e)
    }
  }

  const ctx: SettingsContext = { initial, now: computed(() => withStores(settings())), f, ui, cat, saved, saveError, save, apply, applyUi }
  provide(SETTINGS_CONTEXT, ctx)
  return ctx
}

/** The settings screen's shared state, inside one of its sections. */
export function useSettingsContext(): SettingsContext {
  const ctx = inject(SETTINGS_CONTEXT)
  if (!ctx) throw new Error('useSettingsContext: outside the settings screen')
  return ctx
}
