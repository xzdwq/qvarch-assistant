import { chatLink } from '../notebook/links'

/**
 * Work an agent sends into a fork of its chat (as a sub-agent's): the fork has the talk so far, its task is the fork's
 * first message; it works there in parallel, and its result comes back to the chat it was sent from — a line and the
 * fork's link. A fork's agent sends no forks of its own (one level), a turn — a few at most.
 */

/** Forks one turn may send. */
export const FORKS_PER_TURN = 3
const REPORT_MAX = 600

/** The fork's first message: the task, and where it came from. */
export const forkTaskText = (task: string, from: string): string => `Задание из чата «${from}» (работай здесь, итог вернётся туда):\n${task.trim()}`

/** What comes back to the chat the work was sent from: how it went, the answer's start, the fork's link. */
export function forkReportText(fork: { id: string; title: string }, answer: { text: string; error?: string; stopped?: boolean }): string {
  const how = answer.stopped ? 'остановлен' : answer.error ? 'не справился' : 'готов'
  const said = (answer.error && !answer.text.trim() ? answer.error : answer.text).trim().replace(/\s+\n/g, '\n')
  const short = said.length > REPORT_MAX ? `${said.slice(0, REPORT_MAX).trimEnd()}…` : said
  return `Форк ${chatLink(fork.id, fork.title)} ${how}${short ? `:\n${short}` : '.'}`
}
