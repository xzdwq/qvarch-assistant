/// <reference types="vite/client" />
import type { AppAction } from '../../../../shared/actions/action'
import type { SettingField, SettingKind, SettingSet } from './settingField'

/** The settings said as data, found by the build: every `pages/<page>/settings.ts` (its `settings`). */
const FOUND = import.meta.glob<SettingSet>('./pages/*/settings.ts', { eager: true, import: 'settings' })
export const SETTING_FIELDS: readonly SettingField[] = Object.entries(FOUND).flatMap(([file, set]) => {
  const page = file.split('/')[2]
  return Object.entries(set).map(([name, f]) => ({ ...f, id: `${page}.${name}`, page }))
})
/** A page's simple settings (one part of them), in the order they are said. */
export const settingsOf = (page: string, group?: string): readonly SettingField[] => SETTING_FIELDS.filter((f) => f.page === page && (group === undefined || f.group === group))
export function settingField(id: string): SettingField {
  const f = SETTING_FIELDS.find((x) => x.id === id)
  if (!f) throw new Error(`Нет настройки «${id}»`)
  return f
}

/** The type of value an action setting it takes. */
const TYPE: Record<SettingKind, string> = { choice: 'choice', color: 'choice', flag: 'flag', number: 'number' }
/** A setting as an action: named, given its value, applied at once. */
export const settingAction = (f: SettingField): AppAction => ({
  id: f.id,
  home: `setting:${f.page}`,
  title: f.title,
  words: f.words,
  about: f.about,
  icon: 'settings',
  takes: { value: { title: f.title.toLowerCase(), type: TYPE[f.kind], ...(f.options ? { options: f.options } : {}), ...(f.min === undefined ? {} : { min: f.min }), ...(f.max === undefined ? {} : { max: f.max }), ...(f.unit ? { unit: f.unit } : {}) } },
  risk: 'write',
  ai: f.ai,
  stays: true,
})
