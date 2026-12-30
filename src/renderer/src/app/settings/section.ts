import type { SectionModule } from '../sectionModule'
import { settingsFeatures } from './settingsPages'

/** The settings (their own button, not on the bar): its sections are modules (pages/<id>), each saying why it is the person's. */
export const section: SectionModule = {
  order: 80,
  icon: 'settings',
  label: 'Настройки',
  words: ['настройки', 'параметры', 'settings', 'preferences', 'опции'],
  hint: 'Настройки приложения',
  place: 'own',
  ai: { features: settingsFeatures() },
}
