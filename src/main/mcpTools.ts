import type { ApiEndpoint } from '../shared/apiMap/model'
import type { ApiMapHost } from '../shared/browser/api'
import type { Entry, DayData, KindDef, LocalTask, WorkSchedule } from '../shared/types'
import type { CheckProblem, CheckSettings, CheckState } from '../shared/check'
import type { ActivityEvent } from '../shared/tracker/activity'
import type { JiraIssue } from '../shared/jira'
import type { VaultNode } from '../shared/vault'
import type { McpTool } from './mcp'
import { notesTools } from './tools/notesTools'
import { runTools } from './tools/runTools'
import { cronTools } from './tools/cronTools'
import type { CronSchedule } from './cron/cronSchedule'
import { workTools } from './tools/workTools'
import { workPlanTools } from './tools/workPlanTools'
import { workBlockTools } from './tools/workBlockTools'
import { shellTools } from './tools/shellTools'
import type { SshSession } from '../shared/ssh/sessions'
import { dbTools } from './tools/dbTools'
import { knowledgeTools } from './tools/knowledgeTools'
import { appTools } from './tools/appTools'
import { inArea } from '../shared/agent/toolPolicy'
import type { PageActions } from './browser/pageActions'
import type { ExtensionsApi } from '../shared/extensions/api'
import { browserTools } from './tools/browserTools'
import { httpTools } from './tools/httpTools'
import { termTools } from './tools/termTools'
import { releaseTools } from './tools/releaseTools'
import type { Terminals } from './terminal'
import { extensionTools } from './tools/extensionTools'
import type { ExportFormat } from '../shared/notebook/noteExport'
import type { LinkCardData } from '../shared/notebook/linkCards'
import { modelMask } from './agent/modelMask'
import type { DbConn } from '../shared/sql/connection'
import type { DbSchema, SqlRunOut } from '../shared/sql/result'
import type { PerfDeviceId, PerfNetworkId, PerfRun } from '../shared/browser/perf/perfModel'

/**
 * The tools Qvarch gives an AI assistant. Reading and running — always; writing notes and keeping the time —
 * allowed beforehand (the user's choice). The AI may place, move, shift and delete blocks of the timeline (the
 * person's own ones at a higher risk); Outlook meetings are Outlook's, Jira tasks are only read.
 */
export interface ToolCtx {
  tree: () => VaultNode[]
  mkdir: (dir: string, name: string) => string
  issue: (key: string) => JiraIssue | undefined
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
  /** The saved SSH sessions (no passwords). */
  sshSessions: () => SshSession[]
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
}

/** Every tool, by area (their answers masked: the notes' hidden values never reach the AI). */
export const qvarchTools = (c: ToolCtx): McpTool[] =>
  modelMask.tools([
    ...inArea('core', appTools(c)),
    ...inArea('notebook', notesTools(c)),
    ...inArea('notebook', knowledgeTools(c)),
    ...inArea('notebook', runTools(c)),
    ...inArea('browser', browserTools(c)),
    ...inArea('http', httpTools(c)),
    ...inArea('browser', extensionTools(c)),
    ...inArea('tools', cronTools(c)),
    ...inArea('work', workTools(c)),
    ...inArea('work', workPlanTools(c)),
    ...inArea('work', workBlockTools(c)),
    ...inArea('terminal', shellTools(c)),
    ...inArea('terminal', termTools(c)),
    ...inArea('release', releaseTools()),
    ...inArea('terminal', dbTools(c)),
  ])
