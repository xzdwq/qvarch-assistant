import type { SettingsPage } from '../../settingsPage'

/** «Интерфейс» in the settings. */
export const page: SettingsPage = {
  order: 50,
  icon: 'layers',
  label: 'Интерфейс',
  words: ['интерфейс', 'interface', 'остров', 'island', 'таймлайн', 'timeline', 'поиск', 'клавиша поиска'],
  appliesAtOnce: true,
  ai: { tools: ['app_do'] },
}
