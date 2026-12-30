import { BENCH_TOOLS } from '../../../tools/benchTools'
import type { FeatureKind } from '../featureKind'

/** «Инструменты»'s own tools. */
export const kind: FeatureKind = {
  order: 50,
  way: 'window',
  features: () => BENCH_TOOLS.map(({ id, label, hint, icon, words, relates }) => ({ id, title: label, hint, icon, words, relates, home: 'section:tools' })),
}
