import { BROWSER_PANELS } from '../../../browser/panels/browserPanels'
import type { FeatureKind } from '../featureKind'

/** The browser's side panels. */
export const kind: FeatureKind = {
  order: 30,
  way: 'window',
  features: () => BROWSER_PANELS.map(({ id, label, title, icon, words, relates }) => ({ id, title: label, hint: title, icon, words, relates, home: 'section:browser' })),
}
