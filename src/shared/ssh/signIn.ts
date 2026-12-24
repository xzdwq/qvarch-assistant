/** How a session signs in: its password, a key file on this PC, the keys of an SSH agent. */
export const SSH_AUTHS = ['password', 'key', 'agent'] as const
export type SshAuth = (typeof SSH_AUTHS)[number]
export const SSH_AUTH_INFO: Record<SshAuth, { label: string; hint: string }> = {
  password: { label: 'Пароль', hint: 'Пароль пользователя на сервере' },
  key: { label: 'Файл ключа', hint: 'Закрытый ключ на этом компьютере (OpenSSH, PEM)' },
  agent: { label: 'Агент SSH', hint: 'Ключи из агента Windows (служба OpenSSH Authentication Agent) или Pageant' },
}
export const isSshAuth = (v: unknown): v is SshAuth => SSH_AUTHS.some((a) => a === v)

/** What a sign-in may need the person to type: the user's password, the key file's passphrase. */
export const SECRET_KINDS = ['password', 'passphrase'] as const
export type SecretKind = (typeof SECRET_KINDS)[number]

/** The sign-in methods of the protocol ('none' — asks what the server takes; 'agent' — one key of the agent). */
export const SIGN_INS = ['none', 'publickey', 'agent', 'password', 'keyboard-interactive'] as const
export type SignIn = (typeof SIGN_INS)[number]
/** What each way of a session uses, in the order it is tried; after its key a server may want the password too. */
const ORDER: Record<SshAuth, readonly SignIn[]> = {
  password: ['password', 'keyboard-interactive'],
  key: ['publickey', 'password', 'keyboard-interactive'],
  agent: ['agent', 'password', 'keyboard-interactive'],
}
/** The method's name in the server's list. */
const offeredAs = (m: SignIn) => (m === 'agent' ? 'publickey' : m)
const isPasswordStep = (m: SignIn | undefined) => m === 'password' || m === 'keyboard-interactive'

/**
 * Why there is nothing left to try: the server takes none of the session's methods; it refused the key(s); it refused
 * the password; it accepted what there was and wants one more thing the session does not have.
 */
export const SIGN_IN_ENDS = ['notOffered', 'keyRefused', 'passwordRefused', 'wantsMore'] as const
export type SignInEnd = (typeof SIGN_IN_ENDS)[number]

/**
 * A sign-in step by step. What the server refused is never followed by another method: a password sent twice locks a
 * domain account. Only a step the server accepted, wanting one more, goes on.
 */
export class SignInSteps {
  private last?: SignIn
  private readonly tried = new Set<SignIn>()
  /** What the server offered before an agent's key signed: asked again to learn whether it took the key. */
  private before?: { offered: string }
  /** The server accepted a step already. */
  accepted = false
  end?: SignInEnd

  constructor(
    private readonly auth: SshAuth,
    /** The agent's keys, tried one by one. */
    private keys = 0,
  ) {}

  /**
   * The next method; false — over (`end` says why). `offered` — what the server says it takes (none told yet, or an
   * empty list — not known); `partial` — it accepted the last step and wants one more; `signed` — the agent's key just
   * tried signed the sign-in (ssh2 does not tell then whether the server took it: it is asked by 'none').
   */
  next(offered: readonly string[] | null | undefined, partial: boolean, signed = false): SignIn | false {
    if (!this.last) return this.take('none')
    if (this.last === 'agent') {
      if (signed) {
        this.before = { offered: listOf(offered) }
        return this.take('none')
      }
      return --this.keys > 0 ? this.take('agent') : this.over('keyRefused')
    }
    const first = this.last === 'none' && !this.before
    // (a server that took a key offers something else after it)
    const accepted = this.before ? this.before.offered !== listOf(offered) : !first && partial
    this.before = undefined
    if (accepted) this.accepted = true
    else if (!first) return this.over(isPasswordStep(this.last) ? 'passwordRefused' : 'keyRefused')
    const order = ORDER[this.auth]
    const m = order.find((x) => !this.tried.has(x) && (offered?.length ? offered.includes(offeredAs(x)) : x === order[0]))
    return m ? this.take(m) : this.over(this.accepted ? 'wantsMore' : 'notOffered')
  }
  private take(m: SignIn): SignIn {
    this.last = m
    this.tried.add(m)
    return m
  }
  private over(end: SignInEnd): false {
    this.end = end
    return false
  }
}
const listOf = (offered: readonly string[] | null | undefined) => [...(offered ?? [])].sort().join()
