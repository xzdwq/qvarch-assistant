import { shortId } from '../id'
import { cleanForwards, FORWARD_DIRS, sameForward, type PortForward } from './forwards'
import { addressOf, cleanSessionInput, sameAddress, SSH_DEFAULT_PORT, type SshSession, type SshSessionInput } from './sessions'
import { isSshAuth, SECRET_KINDS, SSH_AUTHS } from './signIn'

/** The fields of a session an agent may give (secrets are the person's only: typed in the app's own dialog). */
const TEXT_FIELDS = ['name', 'folder', 'host', 'user', 'startDir', 'keyFile', 'via'] as const

/**
 * A session as an agent sent it → what is saved: without an id — a new one (a key file given — signs in by it), with
 * one — the session there is with only the fields given changed. Secrets are refused; the address changed — the password
 * kept for the old server is forgotten (else it would be sent to the new one).
 */
export function sessionFromAgent(sent: Record<string, unknown>, list: readonly SshSession[]): { input: SshSessionInput; was?: SshSession; forgets: boolean } {
  if (SECRET_KINDS.some((k) => sent[k] !== undefined)) throw new Error('Пароль и фразу ключа инструмент не принимает: их вводит пользователь в окне приложения при подключении')
  const was = sent.id === undefined || sent.id === '' ? undefined : list.find((s) => s.id === sent.id)
  if (sent.id && !was) throw new Error(`Нет сессии ${String(sent.id)} — ssh_sessions`)
  if (sent.auth !== undefined && !isSshAuth(sent.auth)) throw new Error(`auth — одно из: ${SSH_AUTHS.join(', ')}`)
  const next: Record<string, unknown> = was
    ? { ...was }
    : { id: '', port: SSH_DEFAULT_PORT, auth: typeof sent.keyFile === 'string' && sent.keyFile.trim() ? 'key' : 'password', forwards: [] }
  for (const key of TEXT_FIELDS) {
    if (sent[key] === undefined) continue
    if (typeof sent[key] !== 'string') throw new Error(`${key} — строка`)
    next[key] = sent[key]
  }
  if (sent.port !== undefined) next.port = sent.port
  if (sent.auth !== undefined) next.auth = sent.auth
  if (sent.forwards !== undefined) next.forwards = forwardsFromAgent(sent.forwards, was?.forwards ?? [])
  const c = cleanSessionInput(next)
  if (!c.ok) throw new Error(c.error)
  const twin = was ? undefined : list.find((s) => s.name === c.session.name && sameAddress(s, c.session))
  if (twin) throw new Error(`Такая сессия уже есть: «${twin.name}» — ${addressOf(twin)}, id: ${twin.id}`)
  const forgets = !!was?.hasPassword && !sameAddress(was, c.session)
  return { input: forgets ? { ...c.session, password: '' } : c.session, was, forgets }
}

/** The forwards sent whole: one there already keeps its id (it goes on working), a new one gets its own. */
function forwardsFromAgent(v: unknown, had: readonly PortForward[]): PortForward[] {
  if (!Array.isArray(v)) throw new Error('forwards — список')
  for (const f of v as Array<Record<string, unknown> | null>) if (f?.dir !== undefined && !FORWARD_DIRS.some((d) => d === f.dir)) throw new Error(`Проброс: dir — одно из: ${FORWARD_DIRS.join(', ')}`)
  const c = cleanForwards(v)
  if (!c.ok) throw new Error(c.error)
  return c.forwards.map((f) => ({ ...f, id: had.find((h) => sameForward(h, f))?.id ?? shortId() }))
}

/** A session changed, not made: where it goes and what it opens is the person's — asked first. */
export const sessionEditRisky = (args: Record<string, unknown>): boolean => !!args.id
