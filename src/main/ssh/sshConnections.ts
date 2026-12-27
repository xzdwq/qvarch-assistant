import type { Client, ClientChannel, SFTPWrapper } from 'ssh2'
import type { BrowserWindow } from 'electron'
import type { SecretGiven } from '../../shared/ssh/api'
import { addressOf, type SshSession } from '../../shared/ssh/sessions'
import type { SecretKind, SignInEnd } from '../../shared/ssh/signIn'
import { viaChain } from '../../shared/ssh/viaChain'
import { connectError, hopError, SIGN_IN_ENDED } from './connectErrors'
import { checkHostKey } from './hostKeys'
import { KeyLocked, openKeyFile } from './keyFile'
import { SecretNeeded } from './secretNeeded'
import type { SshSessionStore } from './sessionStore'
import { signInHandler, type Credentials } from './signInHandler'
import { agentKeys } from './sshAgent'
import type { WorkLog } from './workLog'

/** A connection with nothing open on it (no tab, no transfer) and unused this long is closed. */
const IDLE_MS = 10 * 60_000
const READY_MS = 20_000
/** An agent may ask the person before it signs or shows its keys. */
const AGENT_MS = 2 * 60_000
const KEEPALIVE_MS = 20_000
/** ssh2, loaded with the first connection (nothing needs it at the app's start). */
const ssh2 = async () => await import('ssh2')

interface Conn {
  client: Client
  session: SshSession
  /** Settles always: signed in, or why not (a connection dropped meanwhile too). */
  ready: Promise<void>
  /** Not signed in yet: `ready` ended with this error (later — nothing). */
  fail: (e: Error) => void
  up: boolean
  /** The person is being asked about the server's key. */
  asking?: boolean
  /** The secrets it signs in with (this session's own). */
  used: Partial<Record<SecretKind, string>>
  /** The person works on its server (not only passes through it to another one). */
  direct: boolean
  /** What is open on it now (a tab, a transfer, a forward, a connection through it): it stays while any is. */
  holds: number
  lastUse: number
  /** Lets go of the connection it goes through. */
  leaveHop?: () => void
  /** The explorer's channel (one, shared by its listings). */
  sftp?: Promise<SFTPWrapper>
}
export interface ConnectionNews {
  /** The person's own connection is there (one made only to go through — not told). */
  opened(id: string): void
  closed(id: string, reason: string): void
}

/** The time to wait for the server: it does not run while the person or an agent is asked. */
class Countdown {
  private timer?: NodeJS.Timeout
  constructor(private readonly out: () => void) {}
  start(ms = READY_MS): void {
    this.stop()
    this.timer = setTimeout(this.out, ms)
  }
  stop(): void {
    clearTimeout(this.timer)
  }
}

/**
 * The SSH connections, one per session, made on first need: a terminal tab's shell, the explorer's SFTP, a channel per
 * transfer, the port forwards — all over it. It goes straight to its server, or through another session's connection
 * (held meanwhile). Each server gets only its own session's key and password, and its own key is checked against
 * known_hosts (asked when new or changed).
 */
export class SshConnections {
  private readonly conns = new Map<string, Conn>()
  /** Passwords a server refused: a kept one is not sent again until a sign-in succeeds (a domain account locks). */
  private readonly refused = new Map<string, string>()
  private readonly timer: NodeJS.Timeout

  constructor(
    private readonly store: SshSessionStore,
    private readonly window: () => BrowserWindow | undefined,
    private readonly news: ConnectionNews,
    private readonly work: WorkLog,
  ) {
    this.timer = setInterval(() => this.closeIdle(), 60_000)
  }

  /**
   * The session's connection: the one there, else one made now. One being made is waited for; it failed for a secret
   * and another one is `given` — made anew with that one. A secret needed — SecretNeeded, for this session or for one
   * on its way. The given ones that signed in are kept when asked to.
   */
  connect(id: string, given: readonly SecretGiven[] = []): Promise<Client> {
    return this.link(id, given, true)
  }
  /** (`direct` — for the person's work there, not to go through it) */
  private async link(id: string, given: readonly SecretGiven[], direct: boolean): Promise<Client> {
    // (loaded before the map is read: no await between the check and the new connection kept)
    const { Client } = await ssh2()
    for (let had = this.conns.get(id); had; had = this.conns.get(id)) {
      try {
        await had.ready
      } catch (e) {
        if (e instanceof SecretNeeded && e.answeredBy(given)) continue
        throw e
      }
      return this.taken(id, had, given, direct)
    }
    const chain = viaChain((x) => this.store.get(x), id)
    if (!chain.ok) throw new Error(chain.error)
    const conn: Conn = { client: new Client(), session: this.store.get(id)!, up: false, used: {}, direct: false, holds: 0, lastUse: Date.now(), ready: Promise.resolve(), fail: () => undefined }
    const late = new Countdown(() => conn.fail(new Error('Сервер не ответил вовремя')))
    conn.ready = this.outcome(id, conn, late)
    this.conns.set(id, conn)
    this.establish(id, conn, given, late).catch((e: unknown) => conn.fail(e instanceof Error ? e : new Error(String(e))))
    await conn.ready
    return this.taken(id, conn, given, direct)
  }
  /** A working connection given to whoever asked. */
  private taken(id: string, c: Conn, given: readonly SecretGiven[], direct: boolean): Client {
    c.lastUse = Date.now()
    for (const g of given) if (g.sessionId === id && g.save && g.value === c.used[g.kind]) this.store.keepSecret(id, g.kind, g.value)
    if (direct && !c.direct && this.conns.get(id) === c) {
      c.direct = true
      this.work.signedIn(id)
      this.news.opened(id)
    }
    return c.client
  }

  /** How the sign-in ends: ready, or the first thing that went wrong. */
  private outcome(id: string, conn: Conn, late: Countdown): Promise<void> {
    return new Promise<void>((ok, fail) => {
      conn.fail = (e) => {
        late.stop()
        fail(e)
        // (let go at once: the next one to connect makes a new connection, never waits for this one)
        if (!conn.up) this.drop(id, conn)
      }
      conn.client.on('ready', () => {
        late.stop()
        // (dropped at the last moment: nobody has it any more)
        if (this.conns.get(id) !== conn) return
        conn.up = true
        this.refused.delete(id)
        ok()
      })
      conn.client.on('error', (e) => (conn.up ? undefined : conn.fail(connectError(e))))
      conn.client.on('change password', () => conn.fail(new Error('Сервер требует сменить пароль — войдите один раз обычным ssh')))
      conn.client.on('close', () => {
        if (!conn.up) return conn.fail(new Error(conn.asking ? 'Сервер закрыл соединение, не дождавшись решения о его ключе — подключитесь ещё раз' : 'Соединение закрыто сервером'))
        this.gone(id, conn, 'соединение закрыто')
      })
    })
  }

  private async establish(id: string, conn: Conn, given: readonly SecretGiven[], late: Countdown): Promise<void> {
    const s = conn.session
    /** (dropped meanwhile: nothing to go on with) */
    const over = () => this.conns.get(id) !== conn
    const credentials = await this.credentials(conn, given, late)
    if (over()) return
    const sock = s.via ? await this.through(conn, given, late, over) : undefined
    if (over()) return void sock?.destroy()
    const verifyKey = async (key: Buffer, verify: (ok: boolean) => void) => {
      late.stop()
      conn.asking = true
      const ok = await checkHostKey(s.host, s.port, key, this.window()).catch(() => false)
      conn.asking = false
      if (over()) return
      if (!ok) return conn.fail(new Error('Подключение отменено: ключ сервера не принят'))
      late.start()
      verify(true)
    }
    late.start()
    conn.client.connect({
      ...(sock ? { sock } : { host: s.host, port: s.port }),
      username: s.user,
      authHandler: signInHandler(credentials, {
        passwordNeeded: (second) => conn.fail(this.passwordNeeded(conn, second)),
        ended: (why) => conn.fail(this.signInFailed(conn, why)),
        signing: (on) => late.start(on ? AGENT_MS : READY_MS),
      }),
      // (counted here: ssh2's own time runs while the person looks at the server's key)
      readyTimeout: 0,
      keepaliveInterval: KEEPALIVE_MS,
      keepaliveCountMax: 3,
      hostVerifier: (key: Buffer, verify: (ok: boolean) => void) => void verifyKey(key, verify),
    })
  }

  /** What the session signs in with, got before its server is called: the password known, the key opened, the agent asked. */
  private async credentials(conn: Conn, given: readonly SecretGiven[], late: Countdown): Promise<Credentials> {
    const s = conn.session
    const password = () => {
      const kept = this.store.secret(s.id, 'password')
      const p = this.givenOf(s.id, 'password', given) ?? (kept === this.refused.get(s.id) ? undefined : kept)
      return p ? (conn.used.password = p) : undefined
    }
    const base = { auth: s.auth, user: s.user, password }
    switch (s.auth) {
      case 'password':
        if (!password()) throw this.passwordNeeded(conn, false)
        return base
      case 'key':
        return { ...base, key: await this.openKey(conn, given) }
      case 'agent':
        late.start(AGENT_MS)
        return { ...base, agentKeys: await agentKeys() }
    }
  }
  private async openKey(conn: Conn, given: readonly SecretGiven[]) {
    const s = conn.session
    const passphrase = this.givenOf(s.id, 'passphrase', given) ?? this.store.secret(s.id, 'passphrase')
    try {
      const key = await openKeyFile(s.keyFile, passphrase)
      conn.used.passphrase = passphrase
      return key
    } catch (e) {
      if (!(e instanceof KeyLocked)) throw e
      const file = s.keyFile.split(/[\\/]/).pop()
      const reason = e.wrong ? `фраза к ключу «${file}» для ${addressOf(s)} не подошла` : `ключ «${file}» для ${addressOf(s)} защищён парольной фразой`
      throw new SecretNeeded({ sessionId: s.id, kind: 'passphrase', reason }, passphrase)
    }
  }
  private givenOf(id: string, kind: SecretKind, given: readonly SecretGiven[]): string | undefined {
    return given.find((g) => g.sessionId === id && g.kind === kind)?.value
  }
  private passwordNeeded(conn: Conn, second: boolean): SecretNeeded {
    const who = addressOf(conn.session)
    const refused = this.refused.get(conn.session.id)
    const reason = refused !== undefined ? `пароль для ${who} не подошёл` : second || conn.session.auth !== 'password' ? `${who} просит ещё и пароль пользователя` : `для ${who} пароль не сохранён`
    return new SecretNeeded({ sessionId: conn.session.id, kind: 'password', reason }, refused)
  }
  private signInFailed(conn: Conn, why: SignInEnd): Error {
    if (why !== 'passwordRefused') return new Error(`Не удалось подключиться: ${SIGN_IN_ENDED[why][conn.session.auth]}`)
    if (conn.used.password !== undefined) this.refused.set(conn.session.id, conn.used.password)
    return this.passwordNeeded(conn, false)
  }

  /** A channel to the session's host from the server it goes through, whose connection is made first and held. */
  private async through(conn: Conn, given: readonly SecretGiven[], late: Countdown, over: () => boolean): Promise<ClientChannel | undefined> {
    const s = conn.session
    const hopName = this.store.get(s.via)?.name ?? s.via
    late.stop()
    let hop: Client
    try {
      hop = await this.link(s.via, given, false)
    } catch (e) {
      throw e instanceof SecretNeeded ? e : new Error(`Через «${hopName}»: ${(e as Error).message}`)
    }
    if (over()) return undefined
    conn.leaveHop = this.holdOn(s.via)
    late.start()
    return new Promise((ok, fail) => hop.forwardOut('127.0.0.1', 0, s.host, s.port, (e, ch) => (e ? fail(new Error(`Через «${hopName}»: ${hopError(e, `${s.host}:${s.port}`)}`)) : ok(ch))))
  }

  /** Something is open on the session's connection (a tab, a transfer, another session's connection), or it is being made. */
  inUse(id: string): boolean {
    const c = this.conns.get(id)
    return !!c && (!c.up || c.holds > 0)
  }
  /** The session's connection closed (`why` — said to whoever waits for it): the next call makes a new one. */
  close(id: string, why: string): void {
    const c = this.conns.get(id)
    if (c?.up) this.gone(id, c, why)
    else c?.fail(new Error(why))
  }

  /** The person's work open on the connection (a tab, a transfer, a forward): not closed as idle until `release` is called. */
  hold(id: string): () => void {
    const c = this.conns.get(id)
    if (!c) return () => undefined
    this.work.opened(id)
    const release = this.holdOn(id)
    let done = false
    return () => {
      if (done) return
      done = true
      release()
      // (a connection already gone ended its work itself)
      if (this.conns.get(id) === c) this.work.closed(id)
    }
  }
  private holdOn(id: string): () => void {
    const c = this.conns.get(id)
    if (!c) return () => undefined
    c.holds++
    let done = false
    return () => {
      if (done) return
      done = true
      c.holds = Math.max(0, c.holds - 1)
      c.lastUse = Date.now()
    }
  }

  /** An interactive shell for a terminal tab (its size as the pane's). */
  async shell(id: string, cols: number, rows: number): Promise<ClientChannel> {
    const client = await this.connect(id)
    return new Promise((ok, fail) => client.shell({ term: 'xterm-256color', cols, rows }, (e, ch) => (e ? fail(e) : ok(ch))))
  }

  /** A command run on the server (no terminal: stdout and stderr apart, an exit code) — a notebook block's script. */
  async exec(id: string, command: string): Promise<ClientChannel> {
    const client = await this.connect(id)
    return new Promise((ok, fail) => client.exec(command, (e, ch) => (e ? fail(e) : ok(ch))))
  }

  /** A working connection is there (nothing is made). */
  connected(id: string): boolean {
    return !!this.conns.get(id)?.up
  }
  /** A command over the connection that is there (none — refused: nothing is made or asked); not the person's work: it does not keep it. */
  async execThere(id: string, command: string): Promise<ClientChannel> {
    const c = this.conns.get(id)
    if (!c?.up) throw new Error('Нет соединения')
    return new Promise((ok, fail) => c.client.exec(command, (e, ch) => (e ? fail(e) : ok(ch))))
  }

  /** A command run in a terminal (as `ssh -t`: it may ask and read the answer; one output stream) — a `tty` block. */
  async execTty(id: string, command: string): Promise<ClientChannel> {
    const client = await this.connect(id)
    // (a dumb, wide terminal: no colours, no cursor tricks, lines not cut at 80)
    return new Promise((ok, fail) => client.exec(command, { pty: { term: 'dumb', cols: 250, rows: 50 } }, (e, ch) => (e ? fail(e) : ok(ch))))
  }

  /** The explorer's SFTP channel (made once; gone with its connection — made again on the next call). */
  async sftp(id: string): Promise<SFTPWrapper> {
    await this.connect(id)
    const c = this.conns.get(id)!
    c.lastUse = Date.now()
    if (!c.sftp) {
      const p: Promise<SFTPWrapper> = this.openSftp(c.client).then(
        (ch) => {
          // (the server closed it: the next listing opens another)
          ch.once('close', () => c.sftp === p && (c.sftp = undefined))
          return ch
        },
        (e) => {
          if (c.sftp === p) c.sftp = undefined
          throw e
        },
      )
      c.sftp = p
    }
    return c.sftp
  }
  /** An SFTP channel of its own (a transfer: the explorer's listings do not wait behind it); the caller ends it. */
  async ownSftp(id: string): Promise<SFTPWrapper> {
    return this.openSftp(await this.connect(id))
  }
  private openSftp(client: Client): Promise<SFTPWrapper> {
    return new Promise((ok, fail) => client.sftp((e, ch) => (e ? fail(e) : ok(ch))))
  }

  private closeIdle(): void {
    const now = Date.now()
    for (const [id, c] of this.conns) if (c.up && !c.holds && now - c.lastUse > IDLE_MS) this.gone(id, c, 'закрыто: не использовалось')
  }
  /** A working connection ended, whoever ended it: told once, after the ones that went through it (they end with it). */
  private gone(id: string, c: Conn, reason: string): void {
    if (this.conns.get(id) !== c) return
    const why = `прервана связь через «${c.session.name}»: ${reason}`
    for (const [other, o] of [...this.conns]) {
      if (o.session.via !== id) continue
      if (o.up) this.gone(other, o, why)
      else o.fail(new Error(`Не удалось подключиться: ${why}`))
    }
    this.drop(id, c)
    this.news.closed(id, reason)
  }
  private drop(id: string, c: Conn): void {
    if (this.conns.get(id) === c) {
      this.conns.delete(id)
      if (c.up) this.work.over(id)
    }
    try {
      c.client.end()
    } catch {
      // gone already
    }
    c.leaveHop?.()
  }
  /** On quit: every connection closed (nobody is told: the windows are going). */
  closeAll(): void {
    clearInterval(this.timer)
    for (const [id, c] of [...this.conns]) this.drop(id, c)
  }
}
