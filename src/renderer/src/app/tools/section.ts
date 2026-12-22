import type { SectionModule } from '../sectionModule'
import { benchFeatures } from './benchTools'

/** «Инструменты»: the workbench tools (its modules) and the sections moved here. */
export const section: SectionModule = {
  order: 70,
  icon: 'wrench',
  label: 'Инструменты',
  hint: 'Небольшие инструменты и разделы, перенесённые сюда',
  place: 'bar',
  ai: { features: benchFeatures() },
}
