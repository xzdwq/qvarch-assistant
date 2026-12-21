import { withEnv } from '../../shared/agent/agentEnv'
import { appEnvVars } from '../app/appEnvironment'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { presetId, type TermAlert, type TermConfig, type TermSession } from '../../shared/terminal'
import { readProjectInfo, ToolVersions } from './projectInfo'
import type { PresetNotes } from './presetNotes'
import { renderPreset, variableValues, type VariableSource } from './presetVariables'
import { commandFailure, isCtrlCExit, lastAcceptedMark, lastPromptMark, openMarkTail, PROMPT_MARK_START, shellArgs, shellEnv } from './shellIntegration'
import { TermConfigFile } from './termConfigFile'
import { windowsShellEnv } from './windowsEnv'
import { newScanState, WatchScanner, type ScanState } from './watchScanner'
import { ptyProcess, type TermProcess } from './termProcess'
import { scanOsc7 } from '../../shared/ssh/remoteShell'

/** Where the terminal gets an SSH server's shell from (the SSH service): a session's name and host, its shell. */
export interface SshShells {
  label(sessionId: string): { title: string; host: string } | undefined
  /** The session's shell over its connection (needing a password — refused, the window asks and connects first). */
  open(sessionId: string, cols: number, rows: number): Promise<TermProcess>
}

/** The output kept for a pane drawn again (characters; trimmed back to it past a quarter more). */
const KEEP = 400_000
/** The output goes to the window in batches (a flood of tiny messages would choke it). */
const SEND_MS = 16
const PWSH7 = 'C:\\Program Files\\PowerShell\\7\\pwsh.exe'
/** A shell whose console did not connect in time is started again so many times. */
const SPAWN_RETRIES = 2

type PtyLib = typeof import('@lydell/node-pty')
/** node-pty (native), loaded with the first shell (nothing needs it at the app's start). */
const loadPty = async (): Promise<PtyLib> => await import('@lydell/node-pty')

/** One shell: its public state, its pseudo-console and what is known of the command going on. */
interface Session {
  s: TermSession
  p: TermProcess
  buf: string
  /** An unfinished mark at the end of the last chunk. */
  carry: string
  startedAt?: number
  /** Ctrl+C was pressed while the command ran. */
  interrupted?: boolean
  /** The last history entry seen (a new one — a command ran). */
  hid?: string
  /** The shell reports an accepted command line (PSReadLine is there). */
  hook?: boolean
  /** Between that report and the prompt: the command's own output. */
  running?: boolean
  out: string
  outTimer?: NodeJS.Timeout
  /** The pane's size last told (a shell started again takes it). */
  cols?: number
  rows?: number
  /** How much output went to the window so far (a pane drawn again skips what its replay held). */
  sent: number
  scan: ScanState
}

/**
 * The terminal's shells: PowerShell in a pseudo-console, alive until the app quits (switching sections never
 * stops them). The prompt is wrapped to report the folder, where node / npm / pnpm are and how the last command
 * ended — the line over the terminal and the status bar's light come from that. Busy = Enter pressed, the prompt
 * not back yet. A command's output also goes to the reactions (WatchScanner).
 */
export class Terminals {
  private sessions = new Map<string, Session>()
  private readonly cfgFile: TermConfigFile
  cfg: TermConfig
  private readonly shell: string
  private readonly versions = new ToolVersions()
  private readonly watches: WatchScanner

  constructor(
    root: string,
    private onData: (id: string, data: string, end: number) => void,
    private onState: (list: TermSession[]) => void,
    onAlerts: (list: TermAlert[], watchError: string) => void,
    private readonly sshShells?: SshShells,
    /** The notebook's notes a preset may name (`note(…)`). */
    private readonly presetNotes?: PresetNotes,
    /** A command line accepted by a local shell (the day's log): the line and the folder it ran in. */
    private readonly onCommand?: (line: string, cwd: string) => void,
  ) {
    this.cfgFile = new TermConfigFile(root)
    this.cfg = this.cfgFile.read()
    this.shell = [PWSH7].find(existsSync) ?? 'powershell.exe'
    this.watches = new WatchScanner((id) => this.sessions.get(id), onAlerts, () => this.changed())
    this.watches.setWatches(this.cfg.watches, false)
  }

  setConfig(c: Partial<TermConfig>): TermConfig {
    this.cfg = { ...this.cfg, ...c }
    this.cfgFile.write(this.cfg)
    if (c.watches) this.watches.setWatches(this.cfg.watches, true)
    return this.cfg
  }

  list(): TermSession[] {
    return [...this.sessions.values()].map((x) => x.s)
  }
  /** What a pane drawn again must show: the shell's output so far (up to `upto` sent; the rest comes as data). */
  replay(id: string): { buf: string; upto: number } {
    const ses = this.sessions.get(id)
    if (!ses) return { buf: '', upto: 0 }
    return { buf: ses.buf.slice(0, ses.buf.length - ses.out.length), upto: ses.sent }
  }

  /**
   * A new shell in a folder (else the last one used, else home), named «pwsh N» with the first free N; its
   * environment read anew (a tool installed meanwhile is there — as in a new tab of Windows Terminal).
   */
  async create(cwd?: string): Promise<TermSession> {
    const dir = this.folderFor(cwd)
    const [vars, pty] = await Promise.all([windowsShellEnv(shellEnv(process.env)), loadPty()])
    const env = withEnv(vars, appEnvVars()) as Record<string, string>
    const used = new Set(this.list().map((s) => s.title))
    let n = 1
    while (used.has(`pwsh ${n}`)) n++
    const id = presetId()
    const ses = { s: { id, title: `pwsh ${n}`, busy: false, info: { cwd: dir } }, buf: '', carry: '', out: '', sent: 0, scan: newScanState() } as Session
    this.sessions.set(id, ses)
    this.spawn(pty, ses, dir, env, 0)
    void this.refresh(ses, dir, [])
    this.changed()
    return ses.s
  }
  /** A shell on an SSH server in a new tab, named as its session (a number added when that name is taken). */
  async createSsh(sessionId: string): Promise<TermSession> {
    const label = this.sshShells?.label(sessionId)
    if (!this.sshShells || !label) throw new Error('Сессия не найдена')
    // (asked before the tab is made: a password needed — no tab is left behind)
    const proc = await this.sshShells.open(sessionId, 120, 30)
    const used = new Set(this.list().map((s) => s.title))
    let title = label.title
    for (let n = 2; used.has(title); n++) title = `${label.title} ${n}`
    const id = presetId()
    const ses = { s: { id, title, busy: false, info: { cwd: '' }, ssh: { id: sessionId, host: label.host } }, buf: '', carry: '', out: '', sent: 0, scan: newScanState() } as Session
    this.sessions.set(id, ses)
    this.attachSsh(ses, proc)
    this.changed()
    return ses.s
  }
  /** An SSH shell's output and end heard (no prompt marks there: its output is all the command's). */
  private attachSsh(ses: Session, p: TermProcess): void {
    ses.p = p
    // a new shell: its folder is not known until its first prompt tells it
    ses.carry = ''
    ses.s.info = { cwd: '' }
    ses.startedAt = undefined
    if (ses.cols && ses.rows) p.resize(ses.cols, ses.rows)
    p.onData((d) => ses.p === p && this.data(ses, d))
    p.onExit((code) => {
      if (ses.p !== p) return
      this.data(ses, '\r\n\x1b[2m— соединение закрыто —\x1b[0m\r\n')
      this.flush(ses)
      ses.s.exited = code
      ses.s.busy = false
      this.changed()
    })
  }
  /** A shell that ended started again in its tab: in its folder, the environment read anew, its output so far kept. */
  async restart(id: string): Promise<void> {
    const ses = this.sessions.get(id)
    if (!ses || ses.s.exited === undefined) return
    if (ses.s.ssh) {
      const proc = await this.sshShells!.open(ses.s.ssh.id, ses.cols ?? 120, ses.rows ?? 30)
      if (this.sessions.get(id) !== ses) return proc.kill()
      Object.assign(ses.s, { exited: undefined, failed: undefined, busy: false })
      this.data(ses, '\r\n\x1b[2m— подключено заново —\x1b[0m\r\n')
      this.attachSsh(ses, proc)
      this.changed()
      return
    }
    const dir = this.folderFor(ses.s.info.cwd)
    const [vars, pty] = await Promise.all([windowsShellEnv(shellEnv(process.env)), loadPty()])
    const env = withEnv(vars, appEnvVars()) as Record<string, string>
    if (this.sessions.get(id) !== ses || ses.s.exited === undefined) return
    Object.assign(ses.s, { exited: undefined, failed: undefined, busy: false })
    Object.assign(ses, { carry: '', hid: undefined, hook: undefined, running: false, interrupted: false, startedAt: undefined })
    this.data(ses, '\r\n\x1b[2m— оболочка перезапущена —\x1b[0m\r\n')
    this.spawn(pty, ses, dir, env, 0)
    this.changed()
  }
  /** The folder a shell starts in: the one asked for, else the last one used, else home (one that is there). */
  private folderFor(cwd?: string): string {
    return [cwd, this.cfg.lastCwd, homedir()].find((d) => d && existsSync(d) && statSync(d).isDirectory())!
  }
  /**
   * The shell's process in its pseudo-console. Its console not connected in time (the library's own 5 s; the app or
   * the computer busy) ends it at once with -1 and no output — started again a couple of times before it is told.
   * The process works in the home folder and goes into `dir` by PowerShell's location (see startLocation): a folder
   * the shell was opened in stays free to delete.
   */
  private spawn(pty: PtyLib, ses: Session, dir: string, env: Record<string, string>, attempt: number): void {
    const args = shellArgs(this.cfg.profile, dir)
    const p = ptyProcess(pty.spawn(this.shell, args, { name: 'xterm-256color', cols: ses.cols ?? 120, rows: ses.rows ?? 30, cwd: homedir(), env }))
    ses.p = p
    let said = false
    p.onData((d) => {
      if (ses.p !== p) return
      said = true
      this.data(ses, d)
    })
    p.onExit((exitCode) => {
      if (ses.p !== p) return
      const mine = this.sessions.get(ses.s.id) === ses
      if (mine && exitCode === -1 && !said && attempt < SPAWN_RETRIES) {
        setTimeout(() => this.sessions.get(ses.s.id) === ses && ses.p === p && this.spawn(pty, ses, dir, env, attempt + 1), 400 * (attempt + 1))
        return
      }
      if (exitCode === -1 && !said) this.data(ses, '\x1b[31mОболочка не запустилась: консоль не подключилась вовремя (приложение или компьютер были заняты). «Перезапустить» — ещё раз.\x1b[0m\r\n')
      this.flush(ses)
      ses.s.exited = exitCode
      ses.s.busy = false
      if (exitCode !== 0 && !isCtrlCExit(exitCode)) ses.s.failed = exitCode
      this.changed()
    })
  }

  /** A chunk of the shell's output: kept, sent on in a batch, its marks read (a command accepted / ended). */
  private data(ses: Session, d: string): void {
    ses.buf = ses.buf.length + d.length > KEEP * 1.25 ? (ses.buf + d).slice(-KEEP) : ses.buf + d
    ses.out += d
    ses.outTimer ??= setTimeout(() => this.flush(ses), SEND_MS)
    // a server's shell: the reactions read all it prints; its folder comes with each prompt (OSC 7 — the hook)
    if (ses.s.ssh) {
      if (this.watches.active) this.watches.feed(ses, d)
      const r = scanOsc7(ses.carry, d)
      ses.carry = r.carry
      const cwd = r.cwds.at(-1)
      if (!cwd) return
      ses.s.info = { cwd }
      // a prompt: the command (if one ran) ended
      if (ses.startedAt) ses.s.lastMs = Date.now() - ses.startedAt
      ses.startedAt = undefined
      ses.s.busy = false
      this.watches.commandEnded(ses)
      this.changed()
      return
    }
    // the marks (one may be split between two chunks)
    const text = ses.carry + d
    let from = ses.carry.length
    // the command line is accepted (its echo is done): from here on — the command's own output
    const qc = lastAcceptedMark(text)
    if (qc) {
      ses.hook = true
      ses.running = true
      from = Math.max(from, qc.end)
      if (qc.line?.trim()) this.onCommand?.(qc.line.trim(), ses.s.info.cwd)
      if (!ses.s.busy) {
        ses.s.busy = true
        ses.startedAt = Date.now()
        this.changed()
      }
    }
    const at = text.indexOf(PROMPT_MARK_START, from)
    // the reactions read what a command printed — not the prompt and the typing
    // (no line-accepted mark — no PSReadLine — then everything after Enter)
    if ((ses.hook ? ses.running : ses.s.busy) && this.watches.active) this.watches.feed(ses, text.slice(from, at < 0 ? text.length : at))
    const mark = lastPromptMark(text)
    ses.carry = openMarkTail(text)
    if (!mark) return
    // the prompt is back: the command ended
    if (ses.startedAt) ses.s.lastMs = Date.now() - ses.startedAt
    ses.startedAt = undefined
    ses.s.busy = false
    ses.running = false
    // a new history entry — a command ended: well, or not (Ctrl+C is no failure)
    if (mark.historyId !== undefined && mark.historyId !== ses.hid) {
      if (ses.hid !== undefined || mark.historyId) ses.s.failed = commandFailure(mark, !!ses.interrupted)
      ses.hid = mark.historyId
    }
    ses.interrupted = false
    this.watches.commandEnded(ses)
    if (mark.cwd && mark.cwd !== this.cfg.lastCwd) this.setConfig({ lastCwd: mark.cwd })
    void this.refresh(ses, mark.cwd || ses.s.info.cwd, mark.tools)
    this.changed()
  }
  /** The output gathered since the last batch goes to the window. */
  private flush(ses: Session): void {
    clearTimeout(ses.outTimer)
    ses.outTimer = undefined
    if (!ses.out) return
    const out = ses.out
    ses.out = ''
    ses.sent += out.length
    this.onData(ses.s.id, out, ses.sent)
  }

  /** Typing into a shell: Enter makes it busy, Ctrl+C while busy marks the command as stopped by hand. */
  write(id: string, data: string): void {
    const ses = this.sessions.get(id)
    if (!ses || ses.s.exited !== undefined) return
    if (ses.s.busy && data.includes('\x03')) ses.interrupted = true
    // (a server's shell tells its prompts only with the folder hook: without it busy is never known there)
    if (/[\r\n]/.test(data) && !ses.s.busy && (!ses.s.ssh || ses.s.info.cwd)) {
      ses.s.busy = true
      ses.startedAt = Date.now()
      ses.interrupted = false
      this.changed()
    }
    try {
      ses.p.write(data)
    } catch {
      // (its shell being started again: the typing waits for none)
    }
  }
  resize(id: string, cols: number, rows: number): void {
    const ses = this.sessions.get(id)
    if (!ses || cols <= 1 || rows <= 1) return
    // (kept: a shell started again takes the pane's size)
    ses.cols = Math.floor(cols)
    ses.rows = Math.floor(rows)
    if (ses.s.exited !== undefined) return
    try {
      ses.p.resize(ses.cols, ses.rows)
    } catch {
      // (its console not connected yet, or gone meanwhile)
    }
  }
  /** A shell ended (its process killed) and forgotten. */
  kill(id: string): void {
    const ses = this.sessions.get(id)
    if (!ses) return
    clearTimeout(ses.outTimer)
    this.watches.forget(ses)
    try {
      ses.p.kill()
    } catch {
      // already gone
    }
    this.sessions.delete(id)
    this.changed()
  }
  rename(id: string, title: string): void {
    const ses = this.sessions.get(id)
    if (ses && title.trim()) ses.s.title = title.trim().slice(0, 40)
    this.changed()
  }
  /** On quit: every shell ends. */
  killAll(): void {
    for (const id of [...this.sessions.keys()]) this.kill(id)
  }
  private changed(): void {
    this.onState(this.list())
  }

  // ---------- the reactions ----------
  alerts(): { list: TermAlert[]; watchError: string } {
    return this.watches.alerts()
  }
  /** Closes a notice (or every one): its lines stay quiet for its shell and reaction. */
  dismiss(id?: string): void {
    this.watches.dismiss(id)
  }

  // ---------- the line over the terminal ----------
  private async refresh(ses: Session, cwd: string, tools: Array<string | undefined>): Promise<void> {
    ses.s.info = await readProjectInfo(cwd, tools, this.versions)
    this.changed()
  }

  /** The folders inside a folder (the path line's "next folder" list). */
  dirs(path: string): string[] {
    try {
      return readdirSync(path, { withFileTypes: true })
        .filter((d) => d.isDirectory() && !d.name.startsWith('$') && d.name !== 'System Volume Information')
        .map((d) => d.name)
        .sort((a, b) => a.localeCompare(b, 'ru', { sensitivity: 'base' }))
    } catch {
      return []
    }
  }

  // ---------- presets and variables ----------
  /** Where a shell's variables are worked out (no shell — the last folder used). */
  private variableSource(id: string | undefined): VariableSource {
    const ses = id ? this.sessions.get(id) : undefined
    return { cwd: ses?.s.info.cwd || this.cfg.lastCwd || homedir(), info: ses?.s.info, vars: this.cfg.vars, shell: this.shell, notes: this.presetNotes }
  }
  /** A preset's command with its `{{ … }}` worked out for a shell, and the inserts that came out empty. */
  render(id: string, cmd: string, answers: Record<string, string>, script?: string): { text: string; empty: string[] } {
    return renderPreset(this.variableSource(id), cmd, answers, script)
  }
  /** Every variable's value for a shell, as text (or its error). */
  values(id?: string): Record<string, { value?: string; error?: string }> {
    return variableValues(this.variableSource(id))
  }
}
