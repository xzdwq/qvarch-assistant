import { THING_KINDS } from '../../../../../../shared/things/things'
import type { FeatureKind } from '../featureKind'

/** The kinds of what the app keeps («заметки», «задачи»…): picked — the search held to the kind. */
export const kind: FeatureKind = {
  order: 100,
  way: 'things',
  features: () => THING_KINDS.map(({ id, many, icon, words, home }) => ({ id, title: many, icon, words, home })),
}
