import { TERM_SIDE_TABS } from '../../../terminal/termSideTabs'
import type { FeatureKind } from '../featureKind'

/** The tabs of the terminal's side panel. */
export const kind: FeatureKind = {
  order: 60,
  way: 'window',
  features: () => TERM_SIDE_TABS.map(({ id, label, icon, words, relates }) => ({ id, title: label, icon, words, relates, home: 'section:terminal' })),
}
