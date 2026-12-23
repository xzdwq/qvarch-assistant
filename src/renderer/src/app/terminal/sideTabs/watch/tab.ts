import type { TermSideTab } from '../../termSideTab'

/** The terminal's side tab «Реакции на слова в выводе». */
export const tab: TermSideTab = {
  order: 40,
  icon: 'bell',
  label: 'Реакции на слова в выводе',
  ai: { none: 'уведомления человеку о словах в выводе' },
}
