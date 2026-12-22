import type { Component } from 'vue'
import { isAppSection } from '@shared/appSections'
import { isKept } from '../../lib/views'
import { MENU_PLACES, sectionOf } from '../sectionModules'
import { viewOf } from '../sectionViews'
import { BENCH_TOOLS } from './benchTools'

/** An item of «Инструменты»: what it is called, its screen; `alive` — once opened it stays (hidden when another is shown). */
export interface ToolItem {
  icon: string
  label: string
  hint: string
  view: Component
  alive?: boolean
}
/** The tools' screens: every `app/tools/<id>/view.ts` (each loaded the first time it is shown). */
const BENCH_VIEWS = import.meta.glob<Component>('./*/view.ts', { eager: true, import: 'view' })

/** An item of «Инструменты» by its id: one of its own tools, or a section moved there (none — neither). */
export function toolItem(id: string): ToolItem | undefined {
  const tool = BENCH_TOOLS.find((t) => t.id === id)
  const view = BENCH_VIEWS[`./${id}/view.ts`]
  if (tool) return view ? { icon: tool.icon, label: tool.label, hint: tool.hint, view } : undefined
  if (!isAppSection(id) || !MENU_PLACES.movable.includes(id)) return undefined
  const s = sectionOf(id)
  return { icon: s.icon, label: s.label, hint: s.hint, view: viewOf(id).view, alive: isKept(id) }
}
