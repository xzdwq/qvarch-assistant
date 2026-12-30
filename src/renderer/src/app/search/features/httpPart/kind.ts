import { HTTP_FEATURES } from '../../../http/httpFeatures'
import type { FeatureKind } from '../featureKind'

/** What the HTTP section can do (a request's tabs, the import, the history…). */
export const kind: FeatureKind = {
  order: 70,
  way: 'window',
  features: () => HTTP_FEATURES.map(({ id, label, about, words, relates }) => ({ id, title: label, hint: about, icon: 'api', words, relates, home: 'section:http' })),
}
