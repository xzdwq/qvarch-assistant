import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { safeStorage } from 'electron'
import { readJsonFile, writeJsonAtomic } from '../fsAtomic'
import { cleanLastUse, type LastUse } from '../../shared/ssh/lastUse'
import { cleanSessionInput, type SshSession, type SshSessionFields, type SshSessionInput } from '../../shared/ssh/sessions'
import { SECRET_KINDS, type SecretKind } from '../../shared/ssh/signIn'

/** Where each secret is kept in the file: encrypted by Windows (base64). */
const SECRET_FIELD = { password: 'secret', passphrase: 'keySecret' } as const satisfies Record<SecretKind, string>
/** A session as kept on disk: its fields, the secrets kept, when it was last worked on. */
type Stored = SshSessionFields & { secret?: string; keySecret?: string; lastUse?: LastUse }

/**
 * The saved SSH sessions in data/ssh-sessions.json. Passwords and keys' passphrases are encrypted by Windows for this
 * user (safeStorage); they leave this class only to connect — the window gets whether one is kept.
 */
export class SshSessionStore {
  private readonly file: string
  private list: Stored[]

  constructor(root: string) {
    this.file = join(root, 'ssh-sessions.json')
    const raw = readJsonFile<{ sessions?: unknown[] }>(this.file)?.sessions ?? []
    this.list = raw.flatMap((x) => {
      const c = cleanSessionInput(x)
      if (!c.ok || !c.session.id) return []
      const kept = x as Record<string, unknown>
      const s: Stored = withoutSecrets(c.session)
      for (const kind of SECRET_KINDS) {
        const v = kept[SECRET_FIELD[kind]]
        if (typeof v === 'string' && v) s[SECRET_FIELD[kind]] = v
      }
      const lastUse = cleanLastUse(kept.lastUse)
      return [lastUse ? { ...s, lastUse } : s]
    })
  }

  sessions(): SshSession[] {
    return this.list.map(shown)
  }
  get(id: string): SshSession | undefined {
    const s = this.list.find((x) => x.id === id)
    return s && shown(s)
  }
  /**
   * A session saved: a new id for a new one; its secrets kept, replaced or forgotten as sent (another key file — the
   * old one's passphrase goes); when it was last worked on stays.
   */
  save(input: SshSessionInput): SshSession {
    const c = cleanSessionInput(input)
    if (!c.ok) throw new Error(c.error)
    const fields = withoutSecrets(c.session)
    const was = this.list.find((x) => x.id === fields.id)
    const next: Stored = { ...fields, id: was ? was.id : randomUUID() }
    for (const kind of SECRET_KINDS) {
      const typed = c.session[kind]
      const stays = kind === 'password' || was?.keyFile === fields.keyFile
      const secret = typed === undefined ? (stays ? was?.[SECRET_FIELD[kind]] : undefined) : typed ? encrypt(typed) : undefined
      if (secret) next[SECRET_FIELD[kind]] = secret
    }
    if (was?.lastUse) next.lastUse = was.lastUse
    this.list = was ? this.list.map((x) => (x === was ? next : x)) : [...this.list, next]
    this.write()
    return shown(next)
  }
  remove(id: string): void {
    this.list = this.list.filter((x) => x.id !== id)
    this.write()
  }
  /** The session's kept secret (none, or it cannot be read on this computer — undefined). */
  secret(id: string, kind: SecretKind): string | undefined {
    const secret = this.list.find((x) => x.id === id)?.[SECRET_FIELD[kind]]
    if (!secret || !safeStorage.isEncryptionAvailable()) return undefined
    try {
      return safeStorage.decryptString(Buffer.from(secret, 'base64'))
    } catch {
      return undefined
    }
  }
  /** A secret kept for a session (one that worked). */
  keepSecret(id: string, kind: SecretKind, value: string): void {
    const s = this.list.find((x) => x.id === id)
    if (!s) return
    s[SECRET_FIELD[kind]] = encrypt(value)
    this.write()
  }
  lastUse(id: string): LastUse | undefined {
    return this.list.find((x) => x.id === id)?.lastUse
  }
  keepLastUse(id: string, use: LastUse): void {
    const s = this.list.find((x) => x.id === id)
    if (!s) return
    s.lastUse = use
    this.write()
  }
  private write(): void {
    writeJsonAtomic(this.file, { sessions: this.list }, 2)
  }
}

function withoutSecrets(s: SshSessionInput): SshSessionFields {
  const { password: _password, passphrase: _passphrase, ...rest } = s
  return rest
}
function shown(s: Stored): SshSession {
  const { secret, keySecret, ...rest } = s
  return { ...rest, hasPassword: !!secret, hasPassphrase: !!keySecret }
}
/** A password encrypted by Windows (base64); encryption not there — refused (a password is never kept in the clear). */
function encrypt(password: string): string {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Шифрование Windows недоступно — пароль не сохранён')
  return safeStorage.encryptString(password).toString('base64')
}
