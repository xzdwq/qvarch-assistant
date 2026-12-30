import type { SectionModule } from '../sectionModule'
import { termSideTabFeatures } from './termSideTabs'

/** The terminal: shells, SSH, databases (its panel under any section). */
export const section: SectionModule = {
  order: 60,
  icon: 'terminal',
  label: 'Терминал',
  words: ['терминал', 'terminal', 'консоль', 'console', 'shell', 'powershell', 'bash', 'командная строка'],
  relates: ['block:shell'],
  hint: 'Терминалы, SSH, базы данных',
  place: 'bar',
  ai: { area: 'terminal', features: termSideTabFeatures() },
}
