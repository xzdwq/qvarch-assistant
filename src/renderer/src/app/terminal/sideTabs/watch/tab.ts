import type { TermSideTab } from '../../termSideTab'

/** The terminal's side tab «Реакции на слова в выводе». */
export const tab: TermSideTab = {
  order: 40,
  icon: 'bell',
  label: 'Реакции на слова в выводе',
  words: ['реакции', 'слова в выводе', 'watch', 'уведомления терминала', 'triggers'],
  ai: { tools: ['term_watches', 'term_watch_save', 'term_watch_delete'] },
}
