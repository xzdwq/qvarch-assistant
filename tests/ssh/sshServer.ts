import { connect, createServer, type AddressInfo, type Server, type Socket } from 'node:net'
import type { Duplex } from 'node:stream'
import ssh2, { type AuthContext, type AuthenticationType, type Connection, type ParsedKey } from 'ssh2'
import type { SecretGiven } from '../../src/shared/ssh/api'
import type { LastUse } from '../../src/shared/ssh/lastUse'
import { cleanSessionInput, type SshSession } from '../../src/shared/ssh/sessions'
import type { SecretKind } from '../../src/shared/ssh/signIn'
import { SshConnections } from '../../src/main/ssh/sshConnections'
import type { SshSessionStore } from '../../src/main/ssh/sessionStore'
import { WorkLog } from '../../src/main/ssh/workLog'

/** An SSH server of the test's own process on 127.0.0.1, and connections to it. Keys are made anew by every run. */

export const PASSWORD = 'right'
const { utils } = ssh2
/**
 * A new key pair. ssh2 cuts the leading zero byte off a public key it makes (1 of 256) and then cannot read that key
 * itself: such a one is made anew. (Keys of ssh-keygen keep the byte and are read.)
 */
export function newKey(passphrase?: string) {
  for (;;) {
    const made = utils.generateKeyPairSync('ed25519', passphrase ? { passphrase, cipher: 'aes256-ctr', rounds: 4 } : undefined)
    if (!(utils.parseKey(made.private, passphrase) instanceof Error)) return made
  }
}
const hostKey = newKey().private

const stops: Array<() => void> = []
/** Everything the test opened, closed (call after each). */
export const stopAll = () => stops.splice(0).forEach((stop) => stop())
export const onStop = (stop: () => void) => void stops.push(stop)

export interface ServerOptions {
  offers?: AuthenticationType[]
  /** How long it thinks over a sign-in, ms. */
  thinks?: number
  /** The public key it knows. */
  knows?: string
  /** After the key it wants the password too. */
  both?: boolean
  /** It lets nobody through itself to other addresses. */
  closed?: boolean
}
/** `seen` — the sign-ins tried, the passwords sent, the connections made and the ones open now. */
export async function sshServer(o: ServerOptions = {}) {
  const first = o.offers ?? ['password', 'keyboard-interactive']
  const known = o.knows ? (utils.parseKey(o.knows) as ParsedKey) : undefined
  const seen = { methods: [] as string[], passwords: [] as string[], connections: 0 }
  const open = new Set<Connection>()
  const listening = new Map<string, Server>()

  /** (`keyed` — the connections whose key was taken: they are offered only what is left) */
  const keyed = new Set<Connection>()
  const answer = (c: Connection, ctx: AuthContext) => {
    const offers = keyed.has(c) ? (['password'] as AuthenticationType[]) : first
    const judge = (given = '') => {
      seen.passwords.push(given)
      return given === PASSWORD ? ctx.accept() : ctx.reject(offers)
    }
    if (ctx.method === 'password') return judge(ctx.password)
    if (ctx.method === 'keyboard-interactive') return ctx.prompt([{ prompt: 'Password:', echo: false }], (a) => judge(a[0]))
    if (ctx.method !== 'publickey' || !known || !ctx.key.data.equals(known.getPublicSSH())) return ctx.reject(offers)
    if (ctx.signature && !known.verify(ctx.blob!, ctx.signature, ctx.hashAlgo)) return ctx.reject(offers)
    if (ctx.signature && o.both) return keyed.add(c), ctx.reject(['password'], true)
    ctx.accept()
  }
  const srv = new ssh2.Server({ hostKeys: [hostKey] }, (c: Connection) => {
    seen.connections++
    open.add(c)
    const ports: string[] = []
    const closePort = (at: string) => void (listening.get(at)?.close(), listening.delete(at))
    c.on('error', () => undefined)
    c.on('close', () => (open.delete(c), ports.forEach(closePort)))
    c.on('authentication', (ctx) => {
      if (ctx.method !== 'none') seen.methods.push(ctx.method)
      setTimeout(() => answer(c, ctx),o.thinks ?? 0)
    })
    c.on('session', (accept) => {
      const s = accept()
      s.on('pty', (ok) => ok?.())
      s.on('shell', (ok) => void ok().write('$ '))
    })
    c.on('tcpip', (accept, reject, info) => {
      if (o.closed) return reject()
      const to = connect(info.destPort, info.destIP)
      let up = false
      to.on('error', () => !up && reject())
      to.once('connect', () => {
        up = true
        joined(to, accept())
      })
    })
    c.on('request', (accept, reject, name, info) => {
      const { bindAddr, bindPort } = info as { bindAddr: string; bindPort: number }
      const at = `${bindAddr}:${bindPort}`
      if (name !== 'tcpip-forward') return closePort(at), accept?.()
      if (o.closed) return reject?.()
      const l = createServer((from) => c.forwardOut(bindAddr, bindPort, from.remoteAddress!, from.remotePort!, (e, ch) => (e ? from.destroy() : joined(from, ch))))
      l.on('error', () => reject?.())
      l.listen(bindPort, bindAddr, () => {
        listening.set(at, l)
        ports.push(at)
        accept?.()
      })
    })
  })
  const cut = () => open.forEach((c) => c.end())
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok))
  onStop(() => (cut(), srv.close()))
  return { port: (srv.address() as AddressInfo).port, seen, open, cut }
}
function joined(socket: Socket, ch: Duplex): void {
  socket.on('error', () => undefined)
  ch.on('error', () => undefined)
  socket.pipe(ch).pipe(socket)
  socket.on('close', () => ch.end())
  ch.on('close', () => socket.destroy())
}

/** A plain TCP server that answers what it is sent, with `name` before it. */
export async function echo(name: string): Promise<number> {
  const s = createServer((c) => (c.on('error', () => undefined), c.on('data', (d) => c.write(`${name}:${d}`))))
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok))
  onStop(() => s.close())
  return (s.address() as AddressInfo).port
}
/** What a port answers to `text` ('' — closed without a word). */
export const talk = (port: number, text: string) =>
  new Promise<string>((ok) => {
    const c = connect(port, '127.0.0.1', () => c.write(text))
    c.on('error', () => undefined)
    c.once('data', (d) => (ok(String(d)), c.destroy()))
    c.once('close', () => ok(''))
  })
/** A port nobody listens on (just now). */
export async function freePort(): Promise<number> {
  const s = createServer()
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok))
  const { port } = s.address() as AddressInfo
  await new Promise((ok) => s.close(ok))
  return port
}

export const sessionOf = (s: Partial<SshSession>): SshSession => {
  const c = cleanSessionInput({ id: 's', host: '127.0.0.1', user: 'u', ...s })
  if (!c.ok) throw new Error(c.error)
  return { ...c.session, hasPassword: false, hasPassphrase: false }
}
/** Connections of these sessions, the secrets kept for them (`id/kind`); what was kept, told, and when each was used. */
export function connectionsOf(list: Array<Partial<SshSession>>, kept: Record<string, string> = {}) {
  const sessions = list.map(sessionOf)
  const closed: Array<{ id: string; reason: string }> = []
  const openedIds: string[] = []
  const uses: Record<string, LastUse> = {}
  const store = {
    get: (id: string) => sessions.find((s) => s.id === id),
    secret: (id: string, kind: SecretKind) => kept[`${id}/${kind}`],
    keepSecret: (id: string, kind: SecretKind, value: string) => void (kept[`${id}/${kind}`] = value),
  }
  const work = new WorkLog({ lastUse: (id) => uses[id], keepLastUse: (id, u) => void (uses[id] = u) }, () => undefined)
  const news = { opened: (id: string) => void openedIds.push(id), closed: (id: string, reason: string) => void closed.push({ id, reason }) }
  const c = new SshConnections(store as unknown as SshSessionStore, () => undefined, news, work)
  onStop(() => c.closeAll())
  return { c, sessions, kept, closed, opened: openedIds, uses, work }
}
export const given = (value: string, save = false, sessionId = 's', kind: SecretKind = 'password'): SecretGiven[] => [{ sessionId, kind, value, save }]
export const whyFailed = (p: Promise<unknown>) => p.then(() => '', (e: Error) => e.message)
