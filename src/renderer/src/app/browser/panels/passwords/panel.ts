import type { BrowserPanel } from '../browserPanel'

/** The saved passwords. */
export const panel: BrowserPanel = {
  order: 70,
  icon: 'lock',
  label: 'Пароли',
  words: ['пароли', 'passwords', 'логины', 'logins'],
  title: 'Сохранённые пароли',
  ai: { none: 'пароли агенту не показываются; вход делает человек' },
}
