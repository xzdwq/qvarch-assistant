import type { SectionModule } from '../sectionModule'

/** The release: built from branches. */
export const section: SectionModule = {
  order: 30,
  icon: 'branch',
  label: 'Релиз',
  hint: 'Сборка релиза из веток',
  place: 'inTools',
  ai: { area: 'release' },
}
