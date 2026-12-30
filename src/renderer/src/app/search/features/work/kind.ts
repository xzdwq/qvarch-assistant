import { WORK_TABS } from '../../../work/workTabs'
import type { FeatureKind } from '../featureKind'

/** «Моя работа»'s tabs. */
export const kind: FeatureKind = {
  order: 40,
  way: 'window',
  features: () => WORK_TABS.map(({ id, label, words, relates }) => ({ id, title: label, icon: 'checkSquare', words, relates, home: 'section:work' })),
}
