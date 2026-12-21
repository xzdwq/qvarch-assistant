import type { QaMark } from '../../shared/browser/constants'
import { durationText } from '../../shared/timeText'
import type { RunState } from './runTypes'

/** Small text helpers of the run reports (a chat, a Jira comment, an e-mail). */
export { cutText } from '../../shared/cutText'
export { durationText, momentText } from '../../shared/timeText'

/** A block run's state in a report's words (when it has nothing more to say: no rows, no answer). */
export const RUN_STATE_TEXT: Record<RunState, string> = { run: 'выполняется', ok: 'выполнен', error: 'ошибка' }
/** A run's state as the report's mark. */
export const STATE_MARK: Record<RunState, string> = { run: '⏳', ok: '✅', error: '❌' }
/** A check's mark in a report. */
export const QA_MARK_SIGN: Record<QaMark, string> = { ok: '✅', warn: '⚠️', fail: '❌' }

/** « за 820 мс» — or nothing when the time is unknown. */
export const tookText = (ms?: number) => (ms !== undefined ? ` за ${durationText(ms)}` : '')
/** A text's lines indented (empty ones stay empty). */
export const indentText = (t: string, pad = '  ') =>
  t
    .split('\n')
    .map((l) => (l.trim() ? pad + l : ''))
    .join('\n')
