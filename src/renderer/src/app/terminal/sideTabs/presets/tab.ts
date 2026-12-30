import type { TermSideTab } from '../../termSideTab'

/** The terminal's side tab «Пресеты — команды в один клик». */
export const tab: TermSideTab = {
  order: 20,
  icon: 'zap',
  opensFirst: true,
  label: 'Пресеты — команды в один клик',
  words: ['пресеты', 'presets', 'команды', 'commands', 'быстрые команды'],
  ai: { tools: ['term_presets', 'term_preset_save', 'term_preset_delete'] },
}
