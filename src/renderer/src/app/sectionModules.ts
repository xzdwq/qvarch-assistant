/// <reference types="vite/client" />
import type { AppSection, SectionSaid } from '../../../shared/appSections'
import type { MenuPlaces } from '../../../shared/places'
import type { SectionModule } from './sectionModule'
import { BENCH_TOOLS } from './tools/benchTools'

/**
 * The window's sections, found by the build: every `app/<id>/section.ts` is one (its `section`; its folder names it).
 * There is no list of ids elsewhere. A file that gives none is said by `sectionModuleFiles` (the tests fail).
 */
const FOUND = import.meta.glob<SectionModule | undefined>('./*/section.ts', { eager: true, import: 'section' })
const idOf = (file: string): string => file.split('/')[1]
/** Each section's file, its folder's id and what it gives (none — not described yet). */
export const sectionModuleFiles = (): ReadonlyArray<{ file: string; id: string; section: SectionModule | undefined }> =>
  Object.entries(FOUND).map(([file, section]) => ({ file, id: idOf(file), section }))

export type Section = SectionModule & { id: AppSection }
/** The sections, in their order. */
export const SECTIONS: readonly Section[] = Object.entries(FOUND)
  .flatMap(([file, s]) => (s ? [{ ...s, id: idOf(file) }] : []))
  .sort((a, b) => a.order - b.order)

/** There is such a section (a remembered or an asked id may name one gone). */
export const isAppSection = (x: unknown): x is AppSection => typeof x === 'string' && SECTIONS.some((s) => s.id === x)

/** A section's module (every id has one — the tests check it). */
export function sectionOf(id: AppSection): Section {
  const s = SECTIONS.find((x) => x.id === id)
  if (!s) throw new Error(`Раздел «${id}» без модуля (app/${id}/section.ts)`)
  return s
}

/** What may stand where in the menu: the sections that say so, «Инструменты»'s own tools. */
export const MENU_PLACES: MenuPlaces = {
  movable: SECTIONS.filter((s) => s.place === 'movable' || s.place === 'inTools').map((s) => s.id),
  byDefault: SECTIONS.filter((s) => s.place === 'inTools').map((s) => s.id),
  tools: BENCH_TOOLS.map((t) => t.id),
}

/** The sections as the agent's context is told of them. */
export const sectionsSaid = (): SectionSaid[] => SECTIONS.map(({ id, label, ai }) => ({ id, label, ai }))
