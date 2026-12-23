import { PERSON_SETS, type SettingsPage } from '../../settingsPage'

/** «Основное» in the settings. */
export const page: SettingsPage = {
  order: 10,
  icon: 'clock',
  label: 'Основное',
  ai: PERSON_SETS('рабочий график, запуск и общие параметры приложения'),
}
