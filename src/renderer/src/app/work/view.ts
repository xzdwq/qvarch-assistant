import { lazyView } from '../../lib/lazyView'
import { dayFocus, openDay, openPlace } from '../../lib/views'
import { readBoardDay } from '../../tracker/board/useBoardPeriod'
import type { SectionView } from '../sectionView'

/** «Моя работа»'s screen: the day's board (the day shown — what the agent is told; an agent goes to a day). */
export const view: SectionView = {
  view: lazyView(() => import('./WorkView.vue')),
  bind: ({ settings }) => ({ settings, focus: dayFocus.value, onSettings: () => openPlace('settings') }),
  page: true,
  open: () => `день ${readBoardDay()}`,
  go: (t) => openDay(t.day ?? ''),
}
