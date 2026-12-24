import { cleanForwards, type PortForward } from './forwards'
import type { LastUse } from './lastUse'
import { isSshAuth, type SshAuth } from './signIn'

/**
 * Saved SSH sessions (as MobaXterm keeps them): where to connect and as whom, in folders. The password and the key's
 * passphrase never come to the window — it only knows whether one is kept.
 */
export interface SshSession {
  id: string
  name: string
  /** The folder in the sessions' tree: 'Работа/Серверы' ('' — at the top). */
  folder: string
  host: string
  port: number
  user: string
  /** Where the file explorer opens ('' — the user's home on the server). */
  startDir: string
  /** The terminal's folder followed (a prompt hook typed in after sign-in — bash / zsh): the explorer and the path line use it. */
  followCwd: boolean
  auth: SshAuth
  /** The private key's path on this PC ('' — none): only the path is kept, never the key. */
  keyFile: string
  /** The session whose server the connection goes through ('' — straight). */
  via: string
  forwards: PortForward[]
  /** A password is kept for it (encrypted; main has it, the window never does). */
  hasPassword: boolean
  /** The key file's passphrase is kept, the same way. */
  hasPassphrase: boolean
  /** When the person last worked there (never connected — none). */
  lastUse?: LastUse
  /** Something is open there now: a tab, a transfer, a command, a forward. */
  active?: boolean
}
/** A session's own fields, without what is only told about it. */
export type SshSessionFields = Omit<SshSession, 'hasPassword' | 'hasPassphrase' | 'lastUse' | 'active'>
/** A session as the window sends it to be saved: its fields, and new secrets (undefined — keep the one kept, '' — forget it). */
export type SshSessionInput = SshSessionFields & { password?: string; passphrase?: string }

export const SSH_DEFAULT_PORT = 22
const MAX_TEXT = 255

const text = (v: unknown, max = MAX_TEXT) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
/** A folder path: its parts trimmed, empty ones dropped, joined by '/'. */
export function cleanFolder(v: unknown): string {
  return text(v, 1000)
    .split(/[\\/]+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .join('/')
}

/**
 * A session as sent (anything) → a valid one, or the reason it is not. The host and the user are needed; the port
 * is 1…65535 (none — 22); the name defaults to user@host; one that says nothing of its sign-in — by its password,
 * straight to its host.
 */
export function cleanSessionInput(v: unknown): { ok: true; session: SshSessionInput } | { ok: false; error: string } {
  const s = (v ?? {}) as Record<string, unknown>
  const host = text(s.host)
  const user = text(s.user)
  if (!host) return { ok: false, error: 'Укажите хост' }
  if (/\s/.test(host)) return { ok: false, error: 'В хосте не должно быть пробелов' }
  if (!user) return { ok: false, error: 'Укажите пользователя' }
  const port = s.port === undefined || s.port === '' ? SSH_DEFAULT_PORT : Number(s.port)
  if (!Number.isInteger(port) || port < 1 || port > 65535) return { ok: false, error: 'Порт — число от 1 до 65535' }
  const auth = isSshAuth(s.auth) ? s.auth : 'password'
  const keyFile = text(s.keyFile, 4096)
  if (auth === 'key' && !keyFile) return { ok: false, error: 'Укажите файл ключа' }
  const f = cleanForwards(s.forwards)
  if (!f.ok) return f
  const session: SshSessionInput = {
    id: text(s.id, 64),
    name: text(s.name) || `${user}@${host}`,
    folder: cleanFolder(s.folder),
    host,
    port,
    user,
    startDir: text(s.startDir, 4096),
    followCwd: s.followCwd !== false,
    auth,
    keyFile,
    via: text(s.via, 64),
    forwards: f.forwards,
  }
  if (typeof s.password === 'string') session.password = s.password
  if (typeof s.passphrase === 'string') session.passphrase = s.passphrase
  return { ok: true, session }
}

/**
 * Whether a session as sent goes to the same server as the same user (one that is not valid — the same: not saved
 * anyway). The way it goes counts: a name seen from another server may be another host.
 */
export function sameAddress(was: Pick<SshSession, 'host' | 'port' | 'user' | 'via'>, sent: unknown): boolean {
  const c = cleanSessionInput(sent)
  return !c.ok || (c.session.host.toLowerCase() === was.host.toLowerCase() && c.session.port === was.port && c.session.user === was.user && c.session.via === was.via)
}

/** user@host[:port] — how a server is told in questions and errors. */
export const addressOf = (s: Pick<SshSession, 'user' | 'host' | 'port'>) => `${s.user}@${s.host}${s.port === SSH_DEFAULT_PORT ? '' : `:${s.port}`}`

/** A folder of the sessions' tree: its sub-folders and its sessions, each sorted by name. */
export interface SessionFolder {
  name: string
  path: string
  folders: SessionFolder[]
  sessions: SshSession[]
}
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'ru', { sensitivity: 'base', numeric: true })

/** The sessions as a tree of their folders (the root has the name ''). */
export function sessionTree(list: readonly SshSession[]): SessionFolder {
  const root: SessionFolder = { name: '', path: '', folders: [], sessions: [] }
  for (const s of list) {
    let at = root
    for (const part of s.folder ? s.folder.split('/') : []) {
      const path = at.path ? `${at.path}/${part}` : part
      let next = at.folders.find((f) => f.name === part)
      if (!next) at.folders.push((next = { name: part, path, folders: [], sessions: [] }))
      at = next
    }
    at.sessions.push(s)
  }
  const sort = (f: SessionFolder) => {
    f.folders.sort(byName)
    f.sessions.sort(byName)
    f.folders.forEach(sort)
  }
  sort(root)
  return root
}

/** How a session is shown in a tab: its name (the address when it has none of its own). */
export const sessionTitle = (s: Pick<SshSession, 'name' | 'user' | 'host'>) => s.name || `${s.user}@${s.host}`
