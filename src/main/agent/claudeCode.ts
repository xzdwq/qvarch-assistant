import { execFile, spawn } from 'node:child_process'
import { mkdtempSync, rm, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { withEnv } from '../../shared/agent/agentEnv'
import { appEnvVars } from '../app/appEnvironment'
import { claudeCodeUsage, type TurnUsage } from '../../shared/agent/usage'
import { CLAUDE_MISSING, commandOf, findClaude, viaShell } from './claudePath'
import { claudeFlags, type ClaudeFlag } from './claudeFlags'
import { ClaudeStream, type StreamTold, type StreamTool } from '../../shared/agent/claudeStream'
import type { JsonObject } from '../../shared/agent/providers'
import { STOPPED } from '../../shared/agent/agentLoop'

/**
 * An agent's turn by Claude Code (`claude -p`): the person's own Claude Code (its sign-in, its model), our tools over
 * the app's MCP server with the turn's token only, a project's folder to read when given. No window, no session kept.
 * Only the tools it may use are given to it: Claude Code's own (shell, edits, web, sub-agents…) would be sent with
 * every step of the model — several times our tools' size — and are never allowed to it here.
 */
export interface ClaudeTurn {
  system: string
  prompt: string
  model?: string
  /** A folder it may read (its own Read / Grep / Glob); it works there. */
  project?: string
  /** More folders it may read besides. */
  dirs?: string[]
  /** Variables put over the app's environment (the profile's: ANTHROPIC_BASE_URL…). */
  env?: Record<string, string>
  /** The app's MCP server for this turn (none — a plain call: no tools at all, a chat's name, a summary). */
  mcp?: { url: string; token: string }
  /** Settings of this turn over the person's own (its reasoning). */
  settings?: JsonObject
  signal: AbortSignal
  /** Its model's steps and its own tools' beginnings, as they come. */
  told?: StreamTold
  /** Each of its own tools (Read, Grep, Glob) as it ended — timed by `clock`. */
  onTool?: (t: StreamTool) => void
  /** The turn's clock, ms (none — from this call's start). */
  clock?: () => number
}

/** What a turn gave: the answer, what it cost (an older Claude Code — not said). */
export interface ClaudeTurnOut {
  text: string
  usage?: TurnUsage
}

const TURN_MS = 20 * 60_000
/** Claude Code's own tools a turn may use: reading the project's folder (none without one). */
const PROJECT_TOOLS = ['Read', 'Grep', 'Glob']
/** A Windows argument for the shell (cmd): quoted when it has spaces or quotes; an empty one — kept as "". */
export const shellArg = (s: string) => (s === '' ? '""' : /[\s"&|<>^]/.test(s) ? `"${s.replace(/"/g, '\\"')}"` : s)

/** The command line of a turn: the options this Claude Code takes (`flags`) — the others left out. */
export function claudeArgs(t: Pick<ClaudeTurn, 'project' | 'dirs' | 'model'> & { mcpFile?: string; systemFile: string; settingsFile?: string }, flags: ReadonlySet<ClaudeFlag>): string[] {
  const own = t.project ? PROJECT_TOOLS : []
  return [
    '-p',
    // (a line per event: its own tools seen as they run; the last line — the result)
    '--output-format',
    'stream-json',
    '--verbose',
    '--no-session-persistence',
    // (no MCP config given: no servers at all — not the person's own ones either)
    '--strict-mcp-config',
    ...(t.mcpFile ? ['--mcp-config', t.mcpFile] : []),
    ...(t.settingsFile && flags.has('--settings') ? ['--settings', t.settingsFile] : []),
    '--append-system-prompt-file',
    t.systemFile,
    // only these of its own tools are sent to the model (our MCP tools are given besides, whole — no tool search)
    ...(flags.has('--tools') ? ['--tools', own.join(',')] : []),
    // (the turn's folder and the like said in the first message: the system prompt stays the same, cached between turns)
    ...(flags.has('--exclude-dynamic-system-prompt-sections') ? ['--exclude-dynamic-system-prompt-sections'] : []),
    ...(t.mcpFile || own.length ? ['--allowedTools', ...(t.mcpFile ? ['mcp__qvarch'] : []), ...own] : []),
    ...[t.project, ...(t.dirs ?? [])].filter((d): d is string => !!d).flatMap((d) => ['--add-dir', d]),
    ...(t.model ? ['--model', t.model] : []),
  ]
}

export async function claudeCodeTurn(t: ClaudeTurn): Promise<ClaudeTurnOut> {
  const bin = await findClaude()
  if (!bin) throw new Error(CLAUDE_MISSING)
  const flags = await claudeFlags(bin)
  const dir = mkdtempSync(join(tmpdir(), 'qa-agent-'))
  const mcpFile = t.mcp ? join(dir, 'mcp.json') : undefined
  const systemFile = join(dir, 'system.md')
  if (mcpFile && t.mcp) writeFileSync(mcpFile, JSON.stringify({ mcpServers: { qvarch: { type: 'http', url: t.mcp.url, headers: { Authorization: `Bearer ${t.mcp.token}` } } } }))
  writeFileSync(systemFile, t.system)
  // (a file, not the JSON itself: the shell would break its quotes)
  const settingsFile = t.settings ? join(dir, 'settings.json') : undefined
  if (settingsFile) writeFileSync(settingsFile, JSON.stringify(t.settings))
  const args = claudeArgs({ project: t.project, dirs: t.dirs, model: t.model, mcpFile, systemFile, settingsFile }, flags)
  return new Promise<ClaudeTurnOut>((ok, fail) => {
    // stopped before it started: nothing is run (an 'abort' already gone would never reach the listener)
    if (t.signal.aborted) {
      dropDir(dir)
      return fail(new Error(STOPPED))
    }
    const shell = viaShell(bin)
    // (its CLAUDE.md read in every folder of the chat, not only where it works: the projects' rules)
    const rulesEnv: Record<string, string> = t.dirs?.length ? { CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD: '1' } : {}
    const p = spawn(commandOf(bin), shell ? args.map(shellArg) : args, { shell, windowsHide: true, cwd: t.project || dir, env: withEnv(withEnv(withEnv(bin.env, appEnvVars()), rulesEnv), t.env ?? {}) })
    const t0 = Date.now()
    const stream = new ClaudeStream(t.clock ?? (() => Date.now() - t0), t.told)
    const told = (tools: StreamTool[]) => tools.forEach((x) => t.onTool?.(x))
    let tail = ''
    let err = ''
    const done = (e?: Error, got?: ClaudeTurnOut) => {
      clearTimeout(timer)
      t.signal.removeEventListener('abort', stop)
      dropDir(dir)
      if (e) fail(e)
      else ok(got ?? { text: '' })
    }
    const stop = () => killTree(p.pid)
    let timedOut = false
    const timer = setTimeout(() => ((timedOut = true), stop()), TURN_MS)
    t.signal.addEventListener('abort', stop)
    // (decoded as a stream: a letter split between two pieces stays whole)
    p.stdout.setEncoding('utf8')
    p.stderr.setEncoding('utf8')
    p.stdout.on('data', (d: string) => {
      tail = (tail + d).slice(-600)
      told(stream.feed(d))
    })
    p.stderr.on('data', (d: string) => (err += d))
    // (it went away since it was found: looked for anew next time)
    p.on('error', (e) => (void findClaude(true), done(new Error(e.message))))
    p.on('close', (code) => {
      told(stream.end())
      // (stopped: what it had said stays — the turn's owner sees by the signal that it was stopped)
      if (t.signal.aborted) return done(undefined, { text: stream.said })
      if (timedOut) return done(new Error(`Claude Code не ответил за ${Math.round(TURN_MS / 60_000)} мин — ход остановлен`))
      const r = stream.result
      if (r && typeof r.result === 'string') {
        if (r.is_error) return done(new Error(r.result || 'Claude Code: ошибка'))
        const usage = claudeCodeUsage(r)
        return done(undefined, { text: r.result, ...(usage ? { usage } : {}) })
      }
      done(new Error((err.trim() || tail.trim() || `Claude Code завершился с кодом ${code}`).slice(0, 600)))
    })
    // (it ended before it read the prompt: its exit says why — a broken pipe unheard would take the app down)
    p.stdin.on('error', () => undefined)
    p.stdin.end(t.prompt, 'utf8')
  })
}
/** A turn's files taken away (Windows may hold the folder a moment after the process: tried again, never thrown). */
const dropDir = (dir: string): void => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }, () => undefined)
/** The process and its children ended (the shell runs claude as a child). */
function killTree(pid?: number): void {
  if (!pid) return
  if (process.platform === 'win32') execFile('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true }, () => undefined)
  else
    try {
      process.kill(-pid)
    } catch {
      // gone
    }
}

/** Claude Code as found here: where, its version (not found / not starting — an error that says so). */
export async function claudeVersion(): Promise<{ file: string; version: string }> {
  const bin = await findClaude(true)
  if (!bin) throw new Error(CLAUDE_MISSING)
  return new Promise((ok, fail) =>
    execFile(commandOf(bin), ['--version'], { shell: viaShell(bin), windowsHide: true, timeout: 30_000, env: bin.env }, (e, out) =>
      e ? fail(new Error(`Claude Code найден (${bin.file}), но не запускается: ${e.message.slice(0, 300)}`)) : ok({ file: bin.file, version: String(out).trim() }),
    ),
  )
}

/**
 * One step without tools by the person's Claude Code (a chat's name, the long discussion summed up): the same call as
 * a turn, with no MCP server, no folder, none of its own tools.
 */
export class ClaudePlainSession {
  constructor(private readonly t: { system: string; prompt: string; model?: string; env?: Record<string, string> }) {}
  async step(signal: AbortSignal): Promise<{ text: string; calls: [] }> {
    const out = await claudeCodeTurn({ ...this.t, signal })
    // (half a summary or half a name is none)
    if (signal.aborted) throw new Error(STOPPED)
    return { text: out.text, calls: [] }
  }
  answer(): void {
    // (no tools: nothing is ever answered)
  }
}
