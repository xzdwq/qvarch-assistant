import { GENERAL_COMMANDS } from '../../../../../../notebook/commands/generalCommands'
import type { FeatureKind } from '../featureKind'

/** The «@» commands that are no component's: picked — the notes having what one puts in (none known — not offered). */
export const kind: FeatureKind = {
  order: 90,
  way: 'notes',
  features: () => GENERAL_COMMANDS.map(({ id, title, hint, icon, words }) => ({ id, title, hint, icon, words })),
}
