/// <reference types="vite/client" />
import type { ApiEndpoint } from '../shared/apiMap/model'
import type { ApiMapHost } from '../shared/browser/api'
import type { Entry, DayData, KindDef, LocalTask, WorkSchedule } from '../shared/types'
import type { CheckProblem, CheckSettings, CheckState } from '../shared/check'
import type { ActivityEvent } from '../shared/tracker/activity'
import type { JiraComment, JiraIssue } from '../shared/jira'
import type { FindAsk, FindResult } from '../shared/things/thing'
import type { VaultNode } from '../shared/vault'
import type { McpTool } from './mcp'
import type { CronSchedule } from './cron/cronSchedule'
import type { SshSession, SshSessionInput } from '../shared/ssh/sessions'
import type { TermConfig } from '../shared/terminal'
import { inArea, type ToolArea } from '../shared/agent/toolPolicy'
import type { Rule } from '../shared/agent/spec/rules'
import { rulesOfModule, type ToolModule } from './tools/toolModule'
import type { PageActions } from './browser/pageActions'
import type { ExtensionsApi } from '../shared/extensions/api'
import type { Terminals } from './terminal'
import type { ExportFormat } from '../shared/notebook/noteExport'
import type { LinkCardData } from '../shared/notebook/linkCards'
import { modelMask } from './agent/modelMask'
import type { TaskNow } from './extensions/appHost'
import type { DbConn } from '../shared/sql/connection'
import type { DbSchema, SqlRunOut } from '../shared/sql/result'
import type { PerfDeviceId, PerfNetworkId, PerfRun } from '../shared/browser/perf/perfModel'

/**
 * The tools Qvarch gives an AI assistant. Reading and running — always; writing notes and keeping the time —
 * allowed beforehand (the user's choice). The AI may place, move, shift and delete blocks of the timeline (the
 * person's own ones at a higher risk); Outlook meetings are Outlook's, Jira tasks are only read.
 */
export interface ToolCtx {
  /** Another program's calls (the MCP server): no card there to confirm a risky step with. */
  outside?: true
  /** The app-wide search: notes, tasks, time, requests, chats, and their ties. */
  find: (ask: FindAsk) => FindResult
  tree: () => VaultNode[]
  mkdir: (dir: string, name: string) => string
  issue: (key: string) => JiraIssue | undefined
  /** A task as Jira has it now (Jira does not answer — as the sync knew it, `stale`; neither — throws); none — no such task. */
  issueNow: (key: string) => Promise<TaskNow | undefined>
  /** A task's latest comments from Jira now (throws: Jira not reachable). */
  issueComments: (key: string) => Promise<{ list: JiraComment[]; total: number }>
  findIssues: (q: string) => JiraIssue[]
  day: (day: string) => DayData
  saveEntry: (day: string, input: Omit<Entry, 'id'> & { id?: string }, opts?: { overlap?: boolean }) => Entry
  /** A block deleted (an Outlook meeting is refused). */
  deleteEntry: (day: string, id: string) => void
  /** Blocks put at their new time together, each on its `lane` (a shift). */
  putEntries: (day: string, list: Entry[]) => void
  /** What the person did through a day (every source; titles only). */
  activityDay: (day: string) => ActivityEvent[]
  /** The person's own tasks (Q-n). */
  tasks: () => LocalTask[]
  /** An own task saved (new — the next Q-n). */
  saveTask: (t: LocalTask) => LocalTask
  /** The working hours (the day's plan fits them). */
  schedule: () => WorkSchedule
  openInBrowser: (url: string) => void
  /** The agent's hands in the built-in browser (opened first when it is not yet). */
  page: () => Promise<PageActions>
  /** The built-in browser's extensions (opened first when it is not yet). */
  extensions: () => Promise<ExtensionsApi>
  /** A page of the built-in browser looked at (what may be acted on, with locators): the address given, else the one shown. */
  lookAtPage: (url?: string) => Promise<string>
  /** The built-in browser's «Проверка» (opened first when it is not yet). */
  browserCheck: () => Promise<{ state: () => CheckState; list: () => CheckProblem[]; set: (p: Partial<CheckSettings>) => CheckState; clear: () => void }>
  /** The built-in browser's API map (opened first when it is not yet). */
  apiMap: () => Promise<{ hosts: () => ApiMapHost[]; list: (host: string) => ApiEndpoint[] }>
  /** The built-in browser's inspector report of a page (its inspector turned on when off). */
  inspectPage: (url?: string) => Promise<string>
  /** A page's load measured apart from the screen: a device, a network held back, its cache off. */
  probePerf: (o: { url: string; device: PerfDeviceId; network: PerfNetworkId; settleMs?: number; scroll?: boolean }) => Promise<PerfRun>
  /** The app's window does it (the notes live there): read, write, create, run, report, refresh. */
  ui: <T>(op: string, args: Record<string, unknown>) => Promise<T>
  /** The kinds of work (which are work, their names). */
  kinds: () => KindDef[]
  /** The notes run on a schedule. */
  crons: CronSchedule
  /** The app's terminals (none — not made yet). */
  terminals: () => Terminals | undefined
  /** The terminal's presets, variables, reactions. */
  termConfig: () => TermConfig
  /** Some of them changed — the window is told (it saves its lists whole: an old one would undo the change). */
  setTermConfig: (patch: Partial<TermConfig>) => void
  /** The saved SSH sessions (no passwords). */
  sshSessions: () => SshSession[]
  /** A session saved (refused with the reason; others go through it — until `sure`). */
  saveSshSession: (s: SshSessionInput, sure: boolean) => SshSession
  deleteSshSession: (id: string) => void
  /** The databases: the connections (no passwords), a connection's tables and columns, a trial read-only query. */
  db: {
    conns: () => DbConn[]
    schema: (conn: string) => Promise<DbSchema | { error: string }>
    query: (conn: string, sql: string) => Promise<SqlRunOut>
  }
  /** A note saved as a PDF / an HTML page at a file; its path. */
  exportNote: (rel: string, format: ExportFormat, out: string) => Promise<string>
  /** A page's card (its title, description, site), read through the browser's profile. */
  linkPreview: (url: string) => Promise<LinkCardData>
  /**
   * The notes' media kept in the vault (a picture → .images, a WebM recording → .audio; what it is — by its bytes): by
   * an address (http(s), data:), or a file the app made for the agent (a page_shot); its vault path.
   */
  media: {
    fromUrl: (url: string) => Promise<string>
    fromShot: (file: string) => Promise<string>
  }
}

/**
 * The tool modules, found by the build: every `tools/*Tools.ts` is one (its `toolModule`). A file that gives none is
 * a module left undescribed — `toolModuleFiles` says which (the tests fail on it).
 */
const FOUND = import.meta.glob<ToolModule | undefined>('./tools/*Tools.ts', { eager: true, import: 'toolModule' })
/** Each module file and what it gives (none — the file is not a module yet). */
export const toolModuleFiles = (): ReadonlyArray<readonly [string, ToolModule | undefined]> => Object.entries(FOUND)
const MODULES = Object.values(FOUND).filter((m): m is ToolModule => !!m)

/** What each area is: its modules' words (an area no module is in — none). */
export const moduleAreaTitles = (): Partial<Record<ToolArea, string>> => {
  const by = new Map<ToolArea, string[]>()
  for (const m of MODULES) by.set(m.area, [...(by.get(m.area) ?? []), m.about])
  return Object.fromEntries([...by].map(([a, said]) => [a, said.join('; ')]))
}

/** The rules of every module's area (the general ones — the turn's protocol and the context parts'). */
export const moduleRules = (): Rule[] => MODULES.flatMap(rulesOfModule)

/** Every tool, by its module's area (their answers masked: the notes' hidden values never reach the AI). */
export const qvarchTools = (c: ToolCtx): McpTool[] => modelMask.tools(MODULES.flatMap((m) => inArea(m.area, m.tools(c))))
