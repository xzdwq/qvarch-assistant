import type { SectionModule } from '../sectionModule'
import { termSideTabFeatures } from './termSideTabs'

/** The terminal: shells, SSH, databases (its panel under any section). */
export const section: SectionModule = {
  order: 60,
  icon: 'terminal',
  label: 'Терминал',
  hint: 'Терминалы, SSH, базы данных',
  place: 'bar',
  ai: { area: 'terminal', features: termSideTabFeatures() },
}
