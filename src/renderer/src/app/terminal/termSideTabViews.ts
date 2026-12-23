import type { Component } from 'vue'
import type { TermView } from './termViewContext'
import type { SideTab } from './termSideTabs'

/** A side tab's list (`sideTabs/<id>/view.ts`, its `view`): the component; `badge` — a colour to blink on the tab (none — quiet). */
export interface TermSideTabView {
  list: Component
  badge?: (v: TermView) => string | undefined
}

/** The tabs' lists, found by the build (every tab has one — the tests check it). */
const FOUND = import.meta.glob<TermSideTabView>('./sideTabs/*/view.ts', { eager: true, import: 'view' })
const BY_ID = new Map(Object.entries(FOUND).map(([file, v]) => [file.split('/')[2], v]))

/** A tab's list. */
export function termSideTabViewOf(id: SideTab): TermSideTabView {
  const v = BY_ID.get(id)
  if (!v) throw new Error(`Вкладка терминала «${id}» без списка (terminal/sideTabs/${id}/view.ts)`)
  return v
}
