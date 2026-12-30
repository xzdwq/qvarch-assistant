import type { TermSideTab } from '../../termSideTab'

/** The terminal's side tab «Сессии SSH». */
export const tab: TermSideTab = {
  order: 10,
  icon: 'monitor',
  label: 'Сессии SSH',
  words: ['ssh', 'сервер', 'server', 'удалённый', 'remote', 'sftp'],
  ai: { tools: ['ssh_sessions', 'ssh_session_save', 'ssh_session_delete'] },
}
