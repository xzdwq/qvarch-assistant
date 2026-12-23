import { PERSON_SETS, type SettingsPage } from '../../settingsPage'

/** «Браузер» in the settings. */
export const page: SettingsPage = {
  order: 110,
  icon: 'browser',
  label: 'Браузер',
  ai: PERSON_SETS('параметры встроенного браузера и импорт из других браузеров'),
}
