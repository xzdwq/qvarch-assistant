import { computed } from 'vue'
import { clampTabColumn, iconsOnly, isTabsPlace, TAB_COLUMN, TABS_PLACE_INFO, type TabsPlace } from '@shared/browser'
import { pointerTravel } from '../../lib/cssZoom'
import { storedRef } from '../../lib/storedRef'

/**
 * Where the section's tabs stand — over the page, or in a column at its left / right (one place and one width for both
 * panes) — and the column's width, dragged by its edge; both remembered.
 */
export function useTabsPlace() {
  const place = storedRef<TabsPlace>('qa.browser.tabsPlace', 'top', false, isTabsPlace)
  const kept = storedRef<number>('qa.browser.tabsWidth', TAB_COLUMN.first)
  const width = computed(() => clampTabColumn(kept.value))
  const flow = computed(() => TABS_PLACE_INFO[place.value].flow)
  /** The tabs are in a column (each group folded on its own there). */
  const inColumn = computed(() => flow.value === 'column')
  /** The column is too narrow for titles: icons alone. */
  const icons = computed(() => inColumn.value && iconsOnly(width.value))
  /** The column's edge dragged (`column` — as wide as it is drawn: a narrow pane may give it less than asked). */
  function onColumnResize(e: PointerEvent, column: HTMLElement | undefined): void {
    const d = pointerTravel(e)
    const w0 = column?.offsetWidth ?? width.value
    const way = place.value === 'right' ? -1 : 1
    const move = (ev: PointerEvent) => (kept.value = clampTabColumn(w0 + d(ev).x * way))
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      document.body.style.cursor = ''
    }
    document.body.style.cursor = 'col-resize'
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  return { place, width, flow, inColumn, icons, onColumnResize }
}
