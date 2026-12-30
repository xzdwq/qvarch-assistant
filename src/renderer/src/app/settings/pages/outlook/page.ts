import { PERSON_SETS, type SettingsPage } from '../../settingsPage'

/** «Outlook и Teams» in the settings. */
export const page: SettingsPage = {
  order: 80,
  icon: 'calendar',
  label: 'Outlook и Teams',
  words: ['outlook', 'teams', 'календарь', 'встречи', 'meetings', 'calendar'],
  relates: ['work:calendar'],
  appliesAtOnce: true,
  ai: PERSON_SETS('вход в учётную запись и что брать из календаря'),
}
