/** The sections of the main window (the bar's ones and the settings): where the person is, where an agent may go. */
export const APP_SECTIONS = ['work', 'notebook', 'release', 'browser', 'http', 'terminal', 'tools', 'settings'] as const
export type AppSection = (typeof APP_SECTIONS)[number]
export const isAppSection = (x: unknown): x is AppSection => typeof x === 'string' && (APP_SECTIONS as readonly string[]).includes(x)

/** Each section's name as the person sees it. */
export const APP_SECTION_LABEL: Record<AppSection, string> = {
  work: 'Моя работа',
  notebook: 'Блокнот',
  release: 'Релиз',
  browser: 'Браузер',
  http: 'HTTP',
  terminal: 'Терминал',
  tools: 'Инструменты',
  settings: 'Настройки',
}
