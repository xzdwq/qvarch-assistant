import type { AppSection } from '@shared/appSections'
import type { SectionView } from './sectionView'

/**
 * The sections' screens, found by the build: every `app/<id>/view.ts` (its `view`) — each loaded the first time it is
 * shown, not with the window's start. One table for every place that shows them: the main area, the split,
 * «Инструменты». A section with a module but no screen fails the tests.
 */
const FOUND = import.meta.glob<SectionView | undefined>('./*/view.ts', { eager: true, import: 'view' })
const VIEWS = new Map(Object.entries(FOUND).flatMap(([file, v]) => (v ? [[file.split('/')[1], v] as const] : [])))

/** A section's screen (every section has one — the tests check it). */
export function viewOf(id: AppSection): SectionView {
  const v = VIEWS.get(id)
  if (!v) throw new Error(`Раздел «${id}» без экрана (app/${id}/view.ts)`)
  return v
}
