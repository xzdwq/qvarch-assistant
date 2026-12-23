import { PERSON_SETS, type SettingsPage } from '../../settingsPage'

/** «Интерфейс» in the settings. */
export const page: SettingsPage = {
  order: 50,
  icon: 'layers',
  label: 'Интерфейс',
  appliesAtOnce: true,
  ai: PERSON_SETS('что и как показывает окно — личный выбор'),
}
