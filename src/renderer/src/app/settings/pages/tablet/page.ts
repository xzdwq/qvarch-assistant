import { PERSON_SETS, type SettingsPage } from '../../settingsPage'

/** «Планшет» in the settings. */
export const page: SettingsPage = {
  order: 70,
  icon: 'penTool',
  label: 'Планшет',
  words: ['планшет', 'tablet', 'перо', 'stylus', 'рисование'],
  relates: ['block:board'],
  ai: PERSON_SETS('подключение планшета для рисования'),
}
