import { SECTIONS } from '../../../sectionModules'
import type { FeatureKind } from '../featureKind'

/** The window's sections, wherever each stands. */
export const kind: FeatureKind = {
  order: 10,
  way: 'window',
  features: () => SECTIONS.map(({ id, label, hint, icon, words, relates }) => ({ id, title: label, hint, icon, words, relates })),
}
