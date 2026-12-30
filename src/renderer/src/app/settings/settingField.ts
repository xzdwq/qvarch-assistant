import type { ActionOption, ActionSaid } from '../../../../shared/actions/action'
import type { WorkPrefs } from '../../../../shared/agent/workPrefs'
import type { BrowserSettings } from '../../../../shared/browser/tabs'
import type { PublicSettings, SettingsPatch } from '../../../../shared/types'
import type { ActionValue } from '../../../../shared/values/value'

/**
 * A simple setting said as data: `pages/<page>/settings.ts` (its `settings`) — the screen's field is drawn by it
 * (SettingField.vue) and the search and the AI set it by it (`look.scheme`). What is more than a value (rules, lists, an
 * import) stays a screen of its own.
 */
export const SETTING_KINDS = ['choice', 'flag', 'number', 'color'] as const
export type SettingKind = (typeof SETTING_KINDS)[number]

/** What is set in the app but kept apart from its settings (settingStores.ts): the browser's, the AIs' work in the chats, the window's scale. */
export interface KeptApart {
  browser: BrowserSettings
  agentWork: WorkPrefs
  window: { zoom: number }
}
export type AppSettings = PublicSettings & KeptApart
export type AppSettingsPatch = SettingsPatch & { [K in keyof KeptApart]?: Partial<KeptApart[K]> }

export interface SettingSaid {
  /** Its whole name, understood by itself (in the search). */
  title: string
  words: readonly string[]
  about: string
  kind: SettingKind
  /** Its short name on the page, under its group's heading; a switch's own words beside it. */
  label?: string
  /** The part of its page it is shown in (none — the page has one). */
  group?: string
  /** What is worth knowing before it is changed: shown under it. */
  note?: string
  options?: readonly ActionOption[]
  min?: number
  max?: number
  /** A number goes by this much (1). */
  step?: number
  unit?: string
  /** It means nothing now (what it is about is off): shown, not to be changed there. */
  idle?: (s: AppSettings) => boolean
  read: (s: AppSettings) => ActionValue
  /** What of the settings its value is (a colour — the colour itself, not its variant's id). */
  write: (v: ActionValue) => AppSettingsPatch
  /** Whether the AI may set it (never — a secret, a connection, the safe, the AI's own rights). */
  ai: ActionSaid['ai']
}
export type SettingSet = Readonly<Record<string, SettingSaid>>
export interface SettingField extends SettingSaid {
  /** `<page>.<its name>` */
  id: string
  page: string
}

/** How a setting looks on its page. */
export type SettingForm = 'buttons' | 'select' | 'slider' | 'input' | 'swatches' | 'switch'
/** So many letters of all the variants fit as buttons: in a row of its own, in a narrow column. */
const BUTTONS_FIT = { row: 60, column: 28 } as const
const BUTTONS_MAX = 3
/** So many steps are still told apart on a slider. */
const SLIDER_STEPS = 20
const FORMS: Record<SettingKind, (f: SettingSaid, place: keyof typeof BUTTONS_FIT) => SettingForm> = {
  choice: (f, place) => ((f.options?.length ?? 0) <= BUTTONS_MAX && (f.options ?? []).reduce((n, o) => n + o.title.length, 0) <= BUTTONS_FIT[place] ? 'buttons' : 'select'),
  color: () => 'swatches',
  flag: () => 'switch',
  number: (f) => (((f.max ?? Infinity) - (f.min ?? 0)) / (f.step ?? 1) <= SLIDER_STEPS ? 'slider' : 'input'),
}
export const settingForm = (f: SettingSaid, place: keyof typeof BUTTONS_FIT): SettingForm => FORMS[f.kind](f, place)

/** A number as the setting keeps it: within its limits, by its step. */
export function steppedNumber(f: Pick<SettingSaid, 'min' | 'max' | 'step'>, v: number): number {
  const step = f.step ?? 1
  const from = f.min ?? 0
  const near = Number.isFinite(v) ? from + Math.round((v - from) / step) * step : from
  return Math.min(f.max ?? Infinity, Math.max(from, near))
}
