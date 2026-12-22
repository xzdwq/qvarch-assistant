import type { SectionModule } from '../sectionModule'

/** The settings (their own button, not on the bar). */
export const section: SectionModule = {
  order: 80,
  icon: 'settings',
  label: 'Настройки',
  hint: 'Настройки приложения',
  place: 'own',
  ai: { none: 'настройки приложения — агент их не меняет' },
}
