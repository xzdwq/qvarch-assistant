import type { TermSideTab } from '../../termSideTab'

/** The terminal's side tab «Пресеты — команды в один клик». */
export const tab: TermSideTab = {
  order: 20,
  icon: 'zap',
  opensFirst: true,
  label: 'Пресеты — команды в один клик',
  ai: { none: 'кнопки человека; команды агент запускает сам (term_run)' },
}
