import { execFile, execFileSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import type { WebContents } from 'electron'
import { clixmlText, launchLocal, launchRemote, launchRemoteTty, remoteKillTree, shellKindOf, takePidMark, valuesPrefix, type ShellKind, type ShellTools } from '../../shared/shell/shells'
import { OutputCollector, stripAnsi, type ShellValue } from '../../shared/shell/output'
import { PromptWatch } from '../../shared/shell/promptWatch'
import { handleMessage, type ShellWorkerMessage } from '../../shared/runner/workerMessages'
import type { ProcessSupervisor } from '../process/processSupervisor'
import { shellEnv } from '../terminal/shellIntegration'
import { windowsShellEnv } from '../terminal/windowsEnv'
import type { SshConnections } from '../ssh/sshConnections'

/** A shell run as the window asks for it: the script (its {{ }} already references), the variables it gets. */
export interface ShellJob {
  lang: string
  script: string
  /** QA_* variables (shared/shell/shells.ts scriptEnv): given in the environment here, assigned first on a server. */
  env: Record<string, string>
  cwd?: string
  /** A saved SSH session: run on that server (none — on this PC). */
  ssh?: string
  /** On a server: run in a terminal (as `ssh -t`) — a program may ask (sudo's password), the person answers. */
  tty?: boolean
  match?: { source: string; flags: string }
  timeoutSec?: number
}
export interface ShellRunResult {
  ok: boolean
  value?: ShellValue
  error?: string
  ms: number
}
type Feed = (stream: 'out' | 'err', chunk: string) => void

/** Live output goes to the window at most this often, at most this much a stream at a time (it keeps 64 KB). */
const OUT_MS = 100
const OUT_MAX = 64 * 1024
const DEFAULT_TIMEOUT = 600

/** Where PowerShell 7 and bash are on this PC (the first that is there). */
function shellTools(): ShellTools {
  const local = process.env.LOCALAPPDATA ?? ''
  const pf = process.env.ProgramFiles ?? 'C:\\Program Files'
  return {
    pwsh: [join(pf, 'PowerShell', '7', 'pwsh.exe')].find(existsSync),
    bash: [join(pf, 'Git', 'bin', 'bash.exe'), join(local, 'Programs', 'Git', 'bin', 'bash.exe')].find(existsSync),
  }
}
/** A local process and everything under it killed (a run that did not end by itself: stopped, timed out, its window gone). */
const killTree = (pid: number) => void execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, () => undefined)

/**
 * The same for every run at once, waited for: the app is quitting, and what it only starts now (a taskkill too) dies
 * with it. All in one call — it looks the trees up while their roots still live.
 */
function killTreesNow(pids: Iterable<number>, waitMs: number): void {
  const roots = [...pids].flatMap((pid) => ['/PID', String(pid)])
  if (!roots.length) return
  try {
    execFileSync('taskkill', [...roots, '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: waitMs })
  } catch {
    // one of them ended by itself meanwhile (the others are killed all the same), or the computer is too busy: the quit goes on
  }
}

/** A server run going on: how to stop it (asked during its connection — kept until it is up). */
interface RemoteRun {
  stop: (why: string) => void
  /** The person's answer typed into its terminal (a `tty` run once it is up; none — not taken). */
  input?: (text: string) => void
}

/**
 * The notebook's shell runs: on this PC — a worker process under the supervisor (its time limit, its window, «Стоп»);
 * its shell's whole tree killed whenever the run ends otherwise than by itself. On a server — a command channel of the
 * session's connection; «Стоп» kills the script's whole process tree there by its id. Output gathered the same way.
 */
export class ShellRuns {
  private readonly remote = new Map<string, RemoteRun>()
  /** The shells of the runs going on here (their process ids). */
  private readonly localPids = new Set<number>()

  constructor(
    private readonly local: ProcessSupervisor<ShellRunResult>,
    private readonly ssh: () => SshConnections | undefined,
    private readonly sendOut: (to: WebContents, runId: string, stream: 'out' | 'err', chunk: string) => void,
    /** A terminal run waits for the person's answer (what it asked), or goes on ('') — the window, the AI learn it. */
    private readonly sendWait: (to: WebContents, runId: string, prompt: string) => void,
    /** How long the quit waits for the local runs' processes to be killed, at most (ms). */
    private readonly quitWaitMs = 3000,
  ) {}

  async run(runId: string, job: ShellJob, owner: WebContents): Promise<ShellRunResult> {
    const kind = shellKindOf(job.lang)
    if (!kind) return { ok: false, error: `Неизвестная оболочка: ${job.lang}`, ms: 0 }
    const out = new OutputCollector(job.match)
    const live = this.liveOut(owner, runId)
    const feed: Feed = (stream, chunk) => {
      out.feed(stream, chunk)
      live(stream, chunk)
    }
    const sec = Math.min(86_400, Math.max(1, Number(job.timeoutSec) || DEFAULT_TIMEOUT))
    const t0 = Date.now()
    /** The folder it runs in, as the value tells it: the block's own, else the home (here, or on the server). */
    const cwd = job.cwd || (job.ssh ? '~' : homedir())
    const ended = (exitCode: number): ShellRunResult => {
      live.flush()
      const raw = out.result(exitCode, Date.now() - t0)
      // (a Windows server's PowerShell writes its errors as CLIXML)
      const value = { ...raw, stderr: clixmlText(raw.stderr), cwd }
      // (a terminal run has one stream: its last line tells the error)
      const last = (value.stderr.trim() || (job.tty ? value.stdout.trim() : '')).split('\n').pop()
      return { ok: value.ok, value, ms: value.ms, ...(value.ok ? {} : { error: `Код выхода ${exitCode}${last ? `: ${last}` : ''}` }) }
    }
    try {
      return job.ssh ? await this.onServer(runId, job, kind, sec, owner, feed, ended) : await this.onPc(runId, job, kind, sec, owner, feed, ended)
    } catch (e) {
      live.flush()
      return { ok: false, error: e instanceof Error ? e.message : String(e), ms: Date.now() - t0 }
    }
  }

  private async onPc(runId: string, job: ShellJob, kind: ShellKind, sec: number, owner: WebContents, feed: Feed, ended: (code: number) => ShellRunResult): Promise<ShellRunResult> {
    // a folder that is not there is an error — never the app's own folder in its place
    if (job.cwd && !(existsSync(job.cwd) && statSync(job.cwd).isDirectory())) throw new Error(`Папка запуска не найдена: ${job.cwd}`)
    const launch = launchLocal(kind, job.script, shellTools())
    // (NO_COLOR: tools that honour it print no colour codes — a block shows text, not a terminal)
    const env = { ...(await windowsShellEnv(shellEnv(process.env))), NO_COLOR: '1', ...job.env }
    let pid: number | undefined
    let byItself = false
    const r = await this.local.start(runId, {
      job: { ...launch, cwd: job.cwd || homedir(), env },
      timeoutSec: sec,
      timeoutError: `Остановлено: дольше ${sec} с (timeout=… в строке блока — дать больше)`,
      owner,
      onMessage: (raw, run) =>
        handleMessage<ShellWorkerMessage>(raw, {
          pid: (m) => {
            pid = m.pid
            this.localPids.add(pid)
          },
          out: (m) => feed(m.stream, m.chunk),
          end: (m) => {
            byItself = true
            run.finish(ended(m.exitCode))
          },
          error: (m) => run.finish({ ok: false, error: m.message, ms: 0 }),
        }),
      exitError: (c) => (c ? `Процесс оболочки завершился (код ${c})` : 'Процесс оболочки завершился'),
    })
    // stopped, timed out, run again, its window closed, its worker gone: what the shell started dies with it
    if (pid) this.localPids.delete(pid)
    if (!byItself && pid) killTree(pid)
    return r
  }

  private async onServer(runId: string, job: ShellJob, kind: ShellKind, sec: number, owner: WebContents, feed: Feed, ended: (code: number) => ShellRunResult): Promise<ShellRunResult> {
    const conns = this.ssh()
    if (!conns || !job.ssh) throw new Error('SSH недоступен')
    const session = job.ssh
    // the block run again: its previous run on the server stops first
    this.remote.get(runId)?.stop('Запущено заново')
    let stopped: string | undefined
    const me: RemoteRun = { stop: (why) => void (stopped ??= why) }
    this.remote.set(runId, me)
    const vars = Object.fromEntries(Object.entries(job.env).map(([k, v]) => [k.replace(/^QA_/, ''), v]))
    const script = valuesPrefix(kind, vars) + job.script
    const tty = !!job.tty
    const launch = tty ? launchRemoteTty(kind, script, job.cwd) : launchRemote(kind, script, job.cwd)
    let ch
    try {
      ch = tty ? await conns.execTty(session, launch.command) : await conns.exec(session, launch.command)
    } catch (e) {
      if (this.remote.get(runId) === me) this.remote.delete(runId)
      throw e
    }
    const release = conns.hold(session)
    return new Promise<ShellRunResult>((done) => {
      let code = -1
      let pid: number | undefined
      let head = ''
      const dec = { out: new StringDecoder('utf8'), err: new StringDecoder('utf8') }
      // bash's first line on the mark's stream (stderr; stdout in a terminal) is its process id: taken out, kept for «Стоп»
      const markStream = tty ? 'out' : 'err'
      const take = (stream: 'out' | 'err', text: string) => {
        if (kind !== 'bash' || stream !== markStream || pid !== undefined) return feed(stream, text)
        head += text
        if (!head.includes('\n')) return
        const m = takePidMark(head)
        pid = m.pid ?? 0
        if (m.rest) feed(stream, m.rest)
      }
      const stop = (why: string) => {
        stopped ??= why
        // the script's whole tree stopped by its id (a second command: the channel's own signal reaches its shell only)
        if (pid) void conns.exec(session, remoteKillTree(pid)).then((k) => (k.on('close', () => undefined), k.end()), () => undefined)
        try {
          ch.signal('KILL')
        } catch {
          // the server takes no signals: the tree kill above and the channel closed end it
        }
        setTimeout(() => ch.close(), pid ? 1500 : 0)
      }
      me.stop = stop
      // asked to stop while it was connecting
      if (stopped) stop(stopped)
      const timer = setTimeout(() => stop(`Остановлено: дольше ${sec} с (timeout=… в строке блока — дать больше)`), sec * 1000)
      // a terminal that asks and waits (sudo's password): told to the window — the person, the AI learn it at once
      const asking = tty ? new PromptWatch((p) => !owner.isDestroyed() && this.sendWait(owner, runId, p ?? '')) : undefined
      // (a terminal's line ends before its stty ran: \r\n — taken as \n)
      ch.on('data', (b: Buffer) => {
        const text = tty ? dec.out.write(b).replace(/\r\n/g, '\n') : dec.out.write(b)
        take('out', text)
        asking?.feed(text)
      })
      ch.stderr.on('data', (b: Buffer) => take('err', dec.err.write(b)))
      ch.on('exit', (c: number | null) => (code = typeof c === 'number' ? c : -1))
      ch.on('close', () => {
        clearTimeout(timer)
        asking?.end()
        if (this.remote.get(runId) === me) this.remote.delete(runId)
        release()
        const r = ended(code)
        done(stopped ? { ...r, ok: false, error: stopped } : r)
      })
      // a terminal stays open for the person's answers (never logged: the terminal itself echoes what it shows)
      if (tty)
        me.input = (text) => {
          asking?.answered()
          ch.write(text)
        }
      else ch.end(launch.stdin ?? '')
    })
  }

  /** The person's answer to a server run in a terminal (sudo's password…): sent as typed; another run — ignored. */
  input(runId: string, text: string): void {
    this.remote.get(runId)?.input?.(text)
  }

  stop(runId: string): void {
    const remote = this.remote.get(runId)
    if (remote) return remote.stop('Остановлено')
    this.local.stop(runId, 'Остановлено')
  }
  /** Every run stopped (the app closing): the local ones, the ones on servers. */
  stopAll(reason: string): void {
    this.local.stopAll(reason)
    killTreesNow(this.localPids, this.quitWaitMs)
    for (const r of [...this.remote.values()]) r.stop(reason)
  }

  /** The output sent to the window in batches (each stream's newest part — the window keeps 64 KB), flushed at the end. */
  private liveOut(to: WebContents, runId: string) {
    const pending: Record<'out' | 'err', string> = { out: '', err: '' }
    let timer: NodeJS.Timeout | undefined
    const flush = () => {
      clearTimeout(timer)
      timer = undefined
      for (const s of ['out', 'err'] as const) {
        if (!pending[s]) continue
        this.sendOut(to, runId, s, pending[s])
        pending[s] = ''
      }
    }
    const push = (stream: 'out' | 'err', chunk: string) => {
      const t = pending[stream] + stripAnsi(chunk)
      pending[stream] = t.length > OUT_MAX ? t.slice(-OUT_MAX) : t
      timer ??= setTimeout(flush, OUT_MS)
    }
    return Object.assign(push, { flush })
  }
}
