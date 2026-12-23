import { PERSON_SETS, type SettingsPage } from '../../settingsPage'

/** «Jira» in the settings. */
export const page: SettingsPage = {
  order: 90,
  icon: 'jira',
  label: 'Jira',
  ai: PERSON_SETS('адрес и секрет доступа к Jira'),
}
