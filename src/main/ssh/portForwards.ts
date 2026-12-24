import { connect as connectTo, createServer, type Socket } from 'node:net'
import type { AcceptConnection, Client, ClientChannel, RejectConnection, TcpConnectionDetails } from 'ssh2'
import { sameForward, type ForwardDir, type ForwardStatus, type PortForward } from '../../shared/ssh/forwards'
import { hopError } from './connectErrors'
import { SecretNeeded } from './secretNeeded'
import type { SshConnections } from './sshConnections'

interface Running extends ForwardStatus {
  forward: PortForward
  /** Switched off, or its connection is gone: nothing it was waiting for counts any more. */
  over: boolean
  /** What to undo, the last opened first. */
  undo: Array<() => void>
  sockets: Set<Socket>
}
const LISTEN_ERRORS: Record<string, string> = {
  EADDRINUSE: 'порт уже занят на этом компьютере',
  EACCES: 'Windows не даёт занять этот порт',
  EADDRNOTAVAIL: 'у этого компьютера нет такого адреса',
}

/**
 * The port forwards switched on: each holds its session's connection, and is shown stopped when that is lost. A
 * connection through a forward that fails ends alone (the forward tells why), the others go on.
 */
export class PortForwards {
  private readonly running = new Map<string, Running>()

  constructor(
    private readonly conns: Pick<SshConnections, 'connect' | 'hold'>,
    private readonly tell: (list: ForwardStatus[]) => void,
  ) {}

  list(): ForwardStatus[] {
    return [...this.running.values()].map(({ sessionId, id, state, error }) => ({ sessionId, id, state, error }))
  }

  /** Switched on; what went wrong is in its status (only a secret needed is thrown: the window asks and calls again). */
  async start(sessionId: string, forward: PortForward): Promise<void> {
    const key = keyOf(sessionId, forward.id)
    const had = this.running.get(key)
    if (had && had.state !== 'failed') return
    const r: Running = { sessionId, id: forward.id, state: 'starting', forward, over: false, undo: [], sockets: new Set() }
    this.running.set(key, r)
    this.changed()
    try {
      const client = await this.conns.connect(sessionId)
      if (r.over) return
      r.undo.push(this.conns.hold(sessionId))
      await OPEN[forward.dir](client, r, (error) => this.note(r, error))
      if (r.over) return release(r)
      r.state = 'on'
    } catch (e) {
      release(r)
      if (r.over) return
      if (e instanceof SecretNeeded) {
        this.running.delete(key)
        this.changed()
        throw e
      }
      r.state = 'failed'
      r.error = e instanceof Error ? e.message : String(e)
    }
    this.changed()
  }
  stop(sessionId: string, id: string): void {
    const r = this.running.get(keyOf(sessionId, id))
    if (!r) return
    this.end(r)
    this.running.delete(keyOf(sessionId, id))
    this.changed()
  }
  /** The session's connection is gone: its forwards stopped, and said so. */
  lost(sessionId: string, reason: string): void {
    for (const r of this.running.values()) {
      if (r.sessionId !== sessionId || r.state === 'failed') continue
      this.end(r)
      r.state = 'failed'
      r.error = `остановлен: ${reason}`
    }
    this.changed()
  }
  /** The session was edited (`forwards` — as they are now): one removed is stopped, one changed goes on as it is now. */
  edited(sessionId: string, forwards: readonly PortForward[]): void {
    for (const r of [...this.running.values()]) {
      const now = r.sessionId === sessionId ? forwards.find((f) => f.id === r.id) : r.forward
      if (now && sameForward(now, r.forward)) continue
      const on = r.state !== 'failed'
      this.stop(sessionId, r.id)
      if (now && on) void this.start(sessionId, now).catch(() => undefined)
    }
  }
  /** On quit: every port let go. */
  stopAll(): void {
    for (const r of this.running.values()) this.end(r)
    this.running.clear()
  }

  private end(r: Running): void {
    r.over = true
    release(r)
  }
  /** How its last connection went (none — well). */
  private note(r: Running, error?: string): void {
    if (r.over || r.error === error) return
    r.error = error
    this.changed()
  }
  private changed(): void {
    this.tell(this.list())
  }
}
const keyOf = (sessionId: string, id: string) => `${sessionId}/${id}`
function release(r: Running): void {
  for (const undo of r.undo.splice(0).reverse()) {
    try {
      undo()
    } catch {
      // its connection is gone: nothing to undo there
    }
  }
  for (const s of r.sockets) s.destroy()
}

/** How each kind is opened (`note` — how a connection through it went). */
const OPEN: Record<ForwardDir, (client: Client, r: Running, note: (error?: string) => void) => Promise<void>> = {
  // a port of this PC: each connection to it goes on from the server
  async local(client, r, note) {
    const f = r.forward
    const refused = (e: Error, socket: Socket) => {
      note(hopError(e, `${f.toHost}:${f.toPort}`))
      socket.destroy()
    }
    const server = createServer({ allowHalfOpen: true, pauseOnConnect: true }, (socket) => {
      track(r, socket)
      try {
        client.forwardOut(socket.remoteAddress ?? '127.0.0.1', socket.remotePort ?? 0, f.toHost, f.toPort, (e, ch) => {
          if (e) return refused(e, socket)
          note()
          join(socket, ch)
        })
      } catch (e) {
        refused(e as Error, socket)
      }
    })
    r.undo.push(() => server.close())
    await new Promise<void>((ok, fail) => {
      server.once('error', (e: NodeJS.ErrnoException) => fail(new Error(LISTEN_ERRORS[e.code ?? ''] ?? `порт не открылся (${e.code ?? e.message})`)))
      server.listen({ host: f.bind, port: f.port, exclusive: true }, ok)
    })
    server.on('error', () => undefined)
  },
  // a port of the server: each connection to it goes on from this PC
  async remote(client, r, note) {
    const f = r.forward
    const onConnection = (d: TcpConnectionDetails, accept: AcceptConnection<ClientChannel>, reject: RejectConnection) => {
      if (d.destIP !== f.bind || d.destPort !== f.port) return
      const socket = connectTo({ host: f.toHost, port: f.toPort, allowHalfOpen: true })
      let taken = false
      track(r, socket)
      socket.on('error', () => !taken && note(`этот компьютер не смог подключиться к ${f.toHost}:${f.toPort}`))
      socket.once('close', () => !taken && quietly(reject))
      socket.once('connect', () => {
        taken = true
        note()
        quietly(() => join(socket, accept()))
      })
    }
    client.on('tcp connection', onConnection)
    r.undo.push(() => client.off('tcp connection', onConnection))
    await new Promise<void>((ok, fail) => client.forwardIn(f.bind, f.port, (e) => (e ? fail(new Error('сервер не открыл порт: он занят или проброс запрещён (AllowTcpForwarding)')) : ok())))
    r.undo.push(() => client.unforwardIn(f.bind, f.port, () => undefined))
  },
}
function quietly(fn: () => void): void {
  try {
    fn()
  } catch {
    // the connection went meanwhile
  }
}
function track(r: Running, socket: Socket): void {
  r.sockets.add(socket)
  // (an error always ends in a close)
  socket.on('error', () => undefined)
  socket.once('close', () => r.sockets.delete(socket))
}
/** Two ends of a connection joined: one side may end while the other still sends; what was sent is delivered. */
function join(socket: Socket, ch: ClientChannel): void {
  ch.on('error', () => undefined)
  const closeChannel = () => quietly(() => ch.close())
  const left = () => {
    ch.resume()
    if (ch.writableFinished) return closeChannel()
    ch.once('finish', closeChannel)
    ch.end()
  }
  if (socket.destroyed) return left()
  socket.once('close', left)
  ch.once('close', () => socket.end(() => socket.destroy()))
  socket.pipe(ch).pipe(socket)
}
