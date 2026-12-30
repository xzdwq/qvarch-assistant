import { app as electronApp } from 'electron'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { writeJsonAtomic } from '../fsAtomic'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { readFile } from 'node:fs/promises'
import type { McpClient } from '../../shared/api'
import { contentsOf, type AppContext } from '../app/appContext'
import { Mcp, type McpTool } from '../mcp'
import type { CronSchedule } from '../cron/cronSchedule'
import { qvarchTools, type ToolCtx } from '../mcpTools'
import { CLAUDE_MISSING, commandOf, findClaude, viaShell } from '../agent/claudePath'
import { deleteEntry, putEntries, saveEntry } from '../tracker/dayEdits'
import { saveTask } from '../tracker/workEdits'
import { dayActivity } from '../tracker/dayActivity'
import { emit, handle, listen } from './router'
import { WindowAsk } from './windowAsk'
import { trialRunId } from '../tools/dbTools'
import { exportNote } from '../vault/noteExport'
import { linkPreviews } from '../browser/linkPreview'
import { PageActions } from '../browser/pageActions'
import { probePerf } from '../browser/perfProbe'
import type { Browser } from '../browser'
import type { AppHost } from '../extensions/appHost'
import { makeAppHost } from '../extensions/makeAppHost'

/** The window's work that may take long (a note's run: its tests, its loops) — waited for up to half an hour. */
// (`report` waits for a run of the note going on — a few minutes at most)
// (`approve` waits for the person's answer to an agent's risky step)
const LONG_OPS: ReadonlySet<string> = new Set(['run', 'cron', 'report', 'approve'])
/** What a person answers when they come back to it (an extension's form) is waited for this long. */
const PERSON_WAIT_MS = 24 * 60 * 60_000

/** What the agents' runner takes from here: the server (turn tokens), what the tools are made of. */
export interface McpHost {
  mcp: Mcp
  toolCtx: ToolCtx
  /** The app as the browser's extensions use it (its AI is set where the agents are). */
  extHost: AppHost
}
/**
 * AI assistants (MCP): the server and its tools; the notes' part is done by the window (where the editor holds the
 * notes) — asked by a message, answered by mcpReply.
 */
export function registerMcpIpc(app: AppContext, crons: CronSchedule): McpHost {
  const asker = new WindowAsk((id, op, args) => {
    const w = contentsOf(app.windows.main)
    if (w) emit(w, 'onMcpCall', id, op, args)
    return !!w
  }, 'Окно Qvarch закрыто — откройте приложение')
  listen('mcpReply', (_e, id, ok, value) => asker.settle(String(id), ok, value))
  listen('mcpReady', () => asker.windowReady())
  /** The window asked to do something with the notes; its answer (a run may take long — tests; the rest — seconds). */
  const askWindow = <T>(op: string, args: Record<string, unknown>): Promise<T> => asker.ask<T>(op, args, LONG_OPS.has(op) ? 30 * 60_000 : 60_000)
  /**
   * The built-in browser: made at start (its IPC is registered before this host), its tabs live without the section
   * shown — an agent's page tools never switch the person's section (only app_open / browser_open show it).
   */
  const browserNow = async (): Promise<Browser> => {
    if (!app.browser) throw new Error('Встроенный браузер недоступен')
    return app.browser
  }
  const terminalsNow = () => {
    if (!app.terminals) throw new Error('Терминалы недоступны')
    return app.terminals
  }
  const sshNow = () => {
    if (!app.ssh) throw new Error('SSH недоступен')
    return app.ssh
  }
  /** Where the agent's page shots are kept (a shot may go into a note from there: media_add). */
  const shotsDir = join(app.store.root, 'agent-shots')
  const toolCtx: ToolCtx = {
    find: (ask) => app.graph.find(ask),
    tree: () => app.vault.tree(),
    mkdir: (dir, name) => app.vault.create(dir, 'folder', name),
    issue: (key) => app.jira.issue(key),
    issueNow: (key) => app.jira.issueNow(key),
    issueComments: (key) => app.jira.comments(key),
    findIssues: (q) => app.jira.find(q, 0, 20).items,
    day: (d) => app.store.day(d),
    saveEntry: (d, input, opts) => saveEntry(app, d, input, opts),
    deleteEntry: (d, id) => deleteEntry(app, d, id),
    putEntries: (d, list) => putEntries(app, d, list),
    tasks: () => app.store.tasks(),
    activityDay: (d) => dayActivity(app, d),
    saveTask: (t) => saveTask(app, t),
    schedule: () => app.store.cfg.schedule,
    terminals: () => app.terminals,
    apiMap: async () => {
      const b = await browserNow()
      return { hosts: () => b.apiMapHosts(), list: (host) => b.apiMapList(host) }
    },
    openInBrowser: (url) =>
      void browserNow().then((b) => {
        b.open(url)
        return askWindow('navigate', { section: 'browser' })
      }).catch(() => undefined),
    page: async () => new PageActions(await browserNow(), shotsDir),
    extensions: async () => (await browserNow()).extensions,
    lookAtPage: async (url) => {
      if (!app.browser) throw new Error('Встроенный браузер ещё не открыт — откройте раздел «Браузер»')
      return app.browser.look(url)
    },
    browserCheck: async () => {
      const b = await browserNow()
      return { state: () => b.checkState(), list: () => b.checkList(), set: (p) => b.checkSet(p), clear: () => b.checkClear() }
    },
    inspectPage: async (url) => {
      if (!app.browser) throw new Error('Встроенный браузер ещё не открыт — откройте раздел «Браузер»')
      return app.browser.inspectFor(url)
    },
    probePerf,
    ui: askWindow,
    kinds: () => app.store.cfg.kinds,
    crons,
    termConfig: () => terminalsNow().cfg,
    setTermConfig: (patch) => app.emitToMain('onTermConfig', terminalsNow().setConfig(patch)),
    sshSessions: () => app.ssh?.sessions() ?? [],
    saveSshSession: (s, sure) => sshNow().saveSession(s, sure),
    deleteSshSession: (id) => sshNow().deleteSession(id),
    db: {
      conns: () => app.sql().conns(),
      schema: (conn) => app.sql().schema(conn),
      // (every connection is read-only: a trial query changes nothing)
      query: (conn, sql) => app.sql().run(trialRunId(), conn, sql, [], 'run'),
    },
    exportNote: async (rel, format, out) => (await exportNote(app.vault, rel, format, undefined, out))!,
    linkPreview: (url) => linkPreviews.get(url),
    media: {
      fromUrl: (url) => app.vault.fetchMedia(url),
      fromShot: async (file) => {
        // (only what the app made for the agent: a file of its shots, never another of the computer)
        const rel = relative(shotsDir, resolve(file))
        if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('Можно взять только снимок page_shot (его путь из ответа)')
        return app.vault.saveMedia(new Uint8Array(await readFile(join(shotsDir, rel))))
      },
    },
  }
  const extHost = makeAppHost(app, toolCtx, (op, args, signal) => asker.askKept(op, args, PERSON_WAIT_MS, signal))
  app.browser?.extensions.useApp(extHost)
  const mcp: Mcp = new Mcp(app.store.root, (): McpTool[] => qvarchTools({ ...toolCtx, outside: true }), electronApp.getVersion())
  void mcp.restart()
  electronApp.on('will-quit', () => mcp.stop())
  handle('mcpInfo', () => mcp.info())
  handle('mcpSet', (_e, patch) => mcp.set(patch ?? {}))
  handle('mcpInstall', (_e, client) => {
    // (anything but Claude Desktop is set up as Claude Code, as before)
    const install = MCP_INSTALLERS[client === 'desktop' ? 'desktop' : 'code']
    return install(mcp.info())
  })
  return { mcp, toolCtx, extHost }
}

type McpServerInfo = ReturnType<Mcp['info']>
/** How Qvarch is set up in each AI client; the answer is what to tell the user. */
const MCP_INSTALLERS: Record<McpClient, (i: McpServerInfo) => Promise<string>> = {
  // Claude Desktop: its config gets the stdio bridge (the app's exe runs it as Node)
  desktop: async (i) => {
    const file = join(electronApp.getPath('appData'), 'Claude', 'claude_desktop_config.json')
    let cfg: { mcpServers?: Record<string, unknown> } = {}
    try {
      if (existsSync(file)) cfg = JSON.parse(readFileSync(file, 'utf8')) as typeof cfg
    } catch {
      throw new Error(`Не удалось прочитать ${file} — поправьте его вручную`)
    }
    cfg.mcpServers = { ...(cfg.mcpServers ?? {}), qvarch: { command: i.exe, args: [i.bridge], env: { ELECTRON_RUN_AS_NODE: '1' } } }
    mkdirSync(join(file, '..'), { recursive: true })
    // (another app's file, with its other servers: never left half-written)
    writeJsonAtomic(file, cfg, 2)
    return `Готово: ${file}. Перезапустите Claude Desktop.`
  },
  // Claude Code (VS Code and the terminal share it): its own command, for the user
  code: async (i) => {
    // (the app is not started from a terminal: Claude Code is looked for where it is usually put, not only on the PATH)
    const bin = await findClaude(true)
    if (!bin) throw new Error(`${CLAUDE_MISSING}. Или выполните команду ниже вручную`)
    const shell = viaShell(bin)
    const { execFile } = await import('node:child_process')
    const run = (args: string[]) =>
      new Promise<string>((ok, fail) =>
        execFile(commandOf(bin), shell ? args.map((a) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)) : args, { shell, timeout: 30_000, windowsHide: true, env: bin.env, encoding: 'utf8' }, (err, out, errOut) =>
          err ? fail(new Error(String(errOut || err.message).trim().slice(0, 400))) : ok(String(out).trim()),
        ),
      )
    // set up anew: one set up before (an old token, an old port) is replaced
    await run(['mcp', 'remove', '--scope', 'user', 'qvarch']).catch(() => undefined)
    return (await run(['mcp', 'add', '--transport', 'http', '--scope', 'user', 'qvarch', i.url, '--header', `Authorization: Bearer ${i.token}`])) || 'Готово: qvarch добавлен в Claude Code'
  },
}
