import { execFile, type ChildProcess } from 'node:child_process'
import { rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { dirname, extname, join } from 'node:path'
import EmbeddedPostgres from 'embedded-postgres'
import { testDir } from './testTemp'

const ATTEMPTS = 3
/** Asked to stop properly this long, then killed. */
const STOP_MS = 30_000
/** One request to stop, and the end of a process already told to: this long. */
const STOP_CALL_MS = 15_000
const EXIT_MS = 5000

const pause = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))
/** Settled, or the time is up — whichever is first (never fails). */
const within = (p: Promise<unknown>, ms: number) => Promise.race([p.then(() => undefined, () => undefined), pause(ms)])
const running = (p: ChildProcess) => p.exitCode === null && p.signalCode === null

/** A free port (the test files start their servers at once — one may take the port meanwhile). */
const freePort = () =>
  new Promise<number>((ok) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const p = (s.address() as { port: number }).port
      s.close(() => ok(p))
    })
  })

/** One server: its own folder and port. */
class Cluster {
  private readonly dir = testDir('pg-')
  private readonly pg: EmbeddedPostgres
  private log = ''

  constructor(readonly port: number) {
    this.pg = new EmbeddedPostgres({
      databaseDir: this.dir,
      user: 'postgres',
      password: 'pw',
      port,
      persistent: true,
      onLog: (m) => (this.log = (this.log + m).slice(-2000)),
      onError: () => undefined,
      // UTF-8 as on a real server (on Windows the default is the system's code page — no emoji there)
      initdbFlags: ['--encoding=UTF8', '--locale=C'],
      // no I/O worker processes: on Windows they outlive the server's stop
      postgresFlags: ['-c', 'io_method=sync'],
    })
  }
  /** The server's process (the library keeps it to itself). */
  get process(): ChildProcess | undefined {
    return this.pg['process']
  }
  async start(stopped: () => boolean): Promise<void> {
    await this.pg.initialise()
    if (stopped()) throw new Error('PostgreSQL остановлен до запуска')
    // (the library fails without a word when the process ends early)
    await this.pg.start().catch((e: unknown) => Promise.reject(e ?? new Error(`PostgreSQL не запустился: ${this.log}`)))
    await this.pg.createDatabase('qa')
  }
  /**
   * Stopped properly (`pg_ctl stop`): the library's own stop kills the process tree, and a process the server makes at
   * that moment stays forever. Killed only when that did not work in time. Not started — nothing to stop.
   */
  async stop(): Promise<void> {
    const server = this.process
    if (server) {
      const exited = new Promise<void>((ok) => (running(server) ? server.once('exit', () => ok()) : ok()))
      // (a server just being started may not take the request yet: asked again)
      for (const end = Date.now() + STOP_MS; running(server) && Date.now() < end; ) {
        await this.askToStop(server)
        await within(exited, 500)
      }
      if (running(server)) await within(this.pg.stop(), EXIT_MS)
      // the library stops what it holds once more when the tests end: a finished process it would wait for forever
      if (!running(server)) this.pg['process'] = undefined
    }
    // (Windows may hold the files a moment more: a later run takes the folder then)
    await rm(this.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => undefined)
  }
  private askToStop(server: ChildProcess): Promise<void> {
    const ctl = join(dirname(server.spawnfile), `pg_ctl${extname(server.spawnfile)}`)
    const args = ['stop', '-m', 'fast', '-w', '-t', String(STOP_CALL_MS / 1000), '-D', this.dir]
    return new Promise((ok) => execFile(ctl, args, { timeout: STOP_CALL_MS + EXIT_MS, windowsHide: true }, () => ok()))
  }
}

/**
 * A PostgreSQL of a test file, database `qa` (user `postgres`, password `pw`). Made before its start, so `afterAll`
 * stops it also when the start failed or did not fit the hook's time: every attempt's server is stopped.
 */
export class TestPg {
  private cluster?: Cluster
  private starting?: Promise<void>
  private stopped = false

  get port(): number {
    return this.cluster!.port
  }
  get url(): string {
    return `postgres://postgres:pw@127.0.0.1:${this.port}/qa`
  }
  /** The server's process (none — not started). */
  get process(): ChildProcess | undefined {
    return this.cluster?.process
  }
  start(): Promise<void> {
    return (this.starting ??= this.run())
  }
  /** Tries again on another port when one was taken meanwhile. */
  private async run(): Promise<void> {
    let last: unknown
    for (let attempt = 0; attempt < ATTEMPTS && !this.stopped; attempt++) {
      const cluster = (this.cluster = new Cluster(await freePort()))
      try {
        return await cluster.start(() => this.stopped)
      } catch (e) {
        last = e
        await cluster.stop()
      }
    }
    throw last ?? new Error('PostgreSQL остановлен до запуска')
  }
  /** Stopped, also halfway through its start (a folder being prepared is waited for: its processes end by themselves). */
  async stop(): Promise<void> {
    this.stopped = true
    if (this.process) await this.cluster!.stop()
    if (this.starting) await within(this.starting, STOP_MS)
    await this.cluster?.stop()
  }
}
