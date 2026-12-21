import { OWN_PREFIX } from './board'
import { isKind } from './tracker/constants'
import type { Entry } from './types'

/** One's own task (Q-n), not a Jira one. */
export const isOwnTask = (key: string) => key.startsWith(OWN_PREFIX)
/** A meeting (from Outlook, or of the built-in kind) / a detected call — the kinds the app itself gives blocks. */
export const isMeeting = (e: Entry) => !!e.outlook || isKind(e.kind, 'meeting')
export const isCall = (e: Entry) => isKind(e.kind, 'call')
