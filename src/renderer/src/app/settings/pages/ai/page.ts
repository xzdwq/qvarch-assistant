import { PERSON_SETS, type SettingsPage } from '../../settingsPage'

/** «ИИ-агенты» in the settings. */
export const page: SettingsPage = {
  order: 120,
  icon: 'sparkles',
  label: 'ИИ-агенты',
  words: ['ии', 'ai', 'агенты', 'agents', 'модель', 'claude', 'harness', 'mcp'],
  relates: ['block:chat'],
  appliesAtOnce: true,
  ai: PERSON_SETS('какие агенты есть, их доступ и правила работы по плану — агент сам себе их не меняет'),
}
