import { PERSON_SETS, type SettingsPage } from '../../settingsPage'

/** «Атрибуты» in the settings. */
export const page: SettingsPage = {
  order: 30,
  icon: 'layers',
  label: 'Атрибуты',
  appliesAtOnce: true,
  ai: PERSON_SETS('какие атрибуты есть у записей и их значения'),
}
