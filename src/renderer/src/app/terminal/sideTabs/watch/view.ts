import type { TermSideTabView } from '../../termSideTabViews'
import TermWatchList from '../../TermWatchList.vue'

/** «Реакции на слова в выводе»'s list. */
export const view: TermSideTabView = {
  list: TermWatchList,
  /** A reaction fired: its colour blinks on the tab. */
  badge: ({ alerts }) => alerts.value[0]?.color,
}
