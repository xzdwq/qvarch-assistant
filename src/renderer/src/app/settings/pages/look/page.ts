import { PERSON_SETS, type SettingsPage } from '../../settingsPage'

/** «Оформление» in the settings. */
export const page: SettingsPage = {
  order: 40,
  icon: 'palette',
  label: 'Оформление',
  ai: PERSON_SETS('тема, цвета и места разделов в меню — личный выбор'),
}
