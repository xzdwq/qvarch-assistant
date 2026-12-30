import { paramsLine } from '../../../../../../shared/actions/plan'
import { APP_ACTIONS } from '../../actions/appActions'
import type { FeatureKind } from '../featureKind'

/** What can be done: picked — done at once, or its value asked right in the line. */
export const kind: FeatureKind = {
  order: 110,
  way: 'run',
  features: () => APP_ACTIONS.map((a) => ({ id: a.id, title: a.title, hint: a.about, icon: a.icon, words: a.words, relates: a.relates, home: a.home, how: a.ai === true ? paramsLine(a) || 'без параметров' : `только человек: ${a.ai.none}` })),
}
