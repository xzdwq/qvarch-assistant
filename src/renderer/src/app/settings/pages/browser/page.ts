import type { SettingsPage } from '../../settingsPage'

/** «Браузер» in the settings. */
export const page: SettingsPage = {
  order: 110,
  icon: 'browser',
  label: 'Браузер',
  words: ['браузер', 'browser', 'импорт закладок', 'импорт паролей', 'user agent'],
  relates: ['section:browser'],
  ai: { tools: ['app_do'] },
}
