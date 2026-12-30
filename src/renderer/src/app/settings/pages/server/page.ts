import { PERSON_SETS, type SettingsPage } from '../../settingsPage'

/** «Сервер и чат» in the settings. */
export const page: SettingsPage = {
  order: 100,
  icon: 'chat',
  label: 'Сервер и чат',
  words: ['сервер', 'server', 'чат', 'chat', 'ключи', 'уведомления'],
  relates: ['block:chat'],
  appliesAtOnce: true,
  ai: PERSON_SETS('адрес сервера, ключи и параметры чата'),
}
