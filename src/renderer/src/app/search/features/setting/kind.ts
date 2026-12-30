import { SETTINGS_PAGES } from '../../../settings/settingsPages'
import type { FeatureKind } from '../featureKind'

/** The settings' pages. */
export const kind: FeatureKind = {
  order: 20,
  way: 'window',
  features: () => SETTINGS_PAGES.map(({ id, label, icon, words, relates }) => ({ id, title: label, icon, words, relates, home: 'section:settings' })),
}
