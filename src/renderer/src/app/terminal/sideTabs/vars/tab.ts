import type { TermSideTab } from '../../termSideTab'

/** The terminal's side tab «Переменные для пресетов». */
export const tab: TermSideTab = {
  order: 30,
  icon: 'braces',
  label: 'Переменные для пресетов',
  words: ['переменные', 'variables', 'env', 'переменные пресетов'],
  ai: { tools: ['term_vars', 'term_var_save', 'term_var_delete'] },
}
