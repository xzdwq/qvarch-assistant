import { StringDecoder } from 'node:string_decoder'
import type { ClientChannel } from 'ssh2'
import { STATS_COMMAND, StatsReader, type ServerStats } from '../../shared/ssh/serverStats'
import type { SshConnections } from './sshConnections'

/** Nothing readable for this long — the server does not tell (not Linux, a router's CLI). */
const FIRST_MS = 15_000
/** The loop broken off while the connection lives (killed on the server) — started again after this. */
const AGAIN_MS = 5000

/** One server being watched. */
interface Watched {
  id: string
  over: boolean
  ch?: ClientChannel
  timer?: NodeJS.Timeout
}

/**
 * The figures of the server on screen: one at a time, over its connection that is there already (never makes one,
 * never asks for a password). `tell` gets each reading, or null — the server does not tell them.
 */
export class ServerMonitor {
  private now?: Watched

  constructor(
    private readonly conns: Pick<SshConnections, 'execThere' | 'connected'>,
    private readonly tell: (id: string, stats: ServerStats | null) => void,
    private readonly wait = { first: FIRST_MS, again: AGAIN_MS },
  ) {}

  /** This session's server watched from now on (none — nobody's). */
  watch(id?: string): void {
    if (this.now?.id === id) return
    if (this.now) this.stop(this.now)
    this.now = id ? { id, over: false } : undefined
    if (this.now) void this.start(this.now)
  }
  private stop(w: Watched): void {
    w.over = true
    clearTimeout(w.timer)
    w.ch?.close()
  }
  private async start(w: Watched): Promise<void> {
    let ch: ClientChannel
    try {
      ch = await this.conns.execThere(w.id, STATS_COMMAND)
    } catch {
      if (!w.over) this.tell(w.id, null)
      return
    }
    if (w.over) return void ch.close()
    w.ch = ch
    const reader = new StatsReader()
    const text = new StringDecoder('utf8')
    let told = false
    w.timer = setTimeout(() => ch.close(), this.wait.first)
    ch.on('data', (d: Buffer) => {
      const stats = w.over ? undefined : reader.feed(text.write(d))
      if (!stats) return
      if (!told) clearTimeout(w.timer)
      told = true
      this.tell(w.id, stats)
    })
    // (read and dropped: an unread stream would hold the channel)
    ch.stderr.on('data', () => undefined)
    ch.on('close', () => {
      if (w.over) return
      clearTimeout(w.timer)
      w.ch = undefined
      if (!told || !this.conns.connected(w.id)) return this.tell(w.id, null)
      w.timer = setTimeout(() => void this.start(w), this.wait.again)
    })
  }
}
