import { stripAnsi } from './output'
import type { TermSession } from '../terminal'

/** A terminal's output as an agent reads it: plain text (no colours, a line redrawn by \r — its last state), the last lines. */
export function termTail(raw: string, lines: number): string {
  const text = stripAnsi(raw)
    .split('\n')
    .map((l) => l.replace(/\r+$/, '').split('\r').pop() ?? '')
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd()
  const all = text.split('\n')
  return (all.length > lines ? [`…(ещё ${all.length - lines} строк выше)`, ...all.slice(-lines)] : all).join('\n')
}

/** A terminal in a line: its id, name, where, what it does. */
export const termLine = (s: TermSession): string =>
  `- ${s.id} «${s.title}»${s.ssh ? ` · SSH ${s.ssh.host}` : ''}${s.info.cwd ? ` · ${s.info.cwd}` : ''} · ${s.exited !== undefined ? `завершён (${s.exited})` : s.busy ? 'выполняет команду' : 'ждёт команду'}${s.failed ? ` · последняя упала (${s.failed})` : ''}`
