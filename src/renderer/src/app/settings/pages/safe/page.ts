import { PERSON_SETS, type SettingsPage } from '../../settingsPage'

/** «Сейф» in the settings. */
export const page: SettingsPage = {
  order: 65,
  icon: 'lock',
  label: 'Сейф',
  appliesAtOnce: true,
  ai: PERSON_SETS('документы под ПИН — ИИ их не видит'),
}
