import type { TermSideTab } from '../../termSideTab'

/** The terminal's side tab «Сессии SSH». */
export const tab: TermSideTab = {
  order: 10,
  icon: 'monitor',
  label: 'Сессии SSH',
  ai: { tools: ['ssh_sessions'] },
}
