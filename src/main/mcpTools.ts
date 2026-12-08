import type { Entry, DayData, KindDef } from '../shared/types'
import type { JiraIssue } from '../shared/jira'
import type { VaultNode } from '../shared/vault'
import type { McpTool } from './mcp'
import { notesTools } from './tools/notesTools'
import { runTools } from './tools/runTools'
import { cronTools } from './tools/cronTools'
import type { CronSchedule } from './cron/cronSchedule'
import { workTools } from './tools/workTools'
import { shellTools } from './tools/shellTools'
import type { SshSession } from '../shared/ssh/sessions'
import { dbTools } from './tools/dbTools'
import { knowledgeTools } from './tools/knowledgeTools'
import type { ExportFormat } from '../shared/notebook/noteExport'
import type { LinkCardData } from '../shared/notebook/linkCards'
import { modelMask } from './agent/modelMask'
import type { DbConn } from '../shared/sql/connection'
import type { DbSchema, SqlRunOut } from '../shared/sql/result'

/**
 * The tools Qvarch gives an AI assistant. Reading and running — always; writing notes and keeping the time —
 * allowed beforehand (the user's choice). Time is never deleted or moved — only created and extended.
 */
export interface ToolCtx {
  tree: () => VaultNode[]
  mkdir: (dir: string, name: string) => string
  issue: (key: string) => JiraIssue | undefined
  findIssues: (q: string) => JiraIssue[]
  day: (day: string) => DayData
  saveEntry: (day: string, input: Omit<Entry, 'id'> & { id?: string }, opts?: { overlap?: boolean }) => Entry
  openInBrowser: (url: string) => void
  /** A page of the built-in browser looked at (what may be acted on, with locators): the address given, else the one shown. */
  lookAtPage: (url?: string) => Promise<string>
  /** The built-in browser's inspector report of a page (its inspector turned on when off). */
  inspectPage: (url?: string) => Promise<string>
  /** The app's window does it (the notes live there): read, write, create, run, report, refresh. */
  ui: <T>(op: string, args: Record<string, unknown>) => Promise<T>
  /** The kinds of work (which are work, their names). */
  kinds: () => KindDef[]
  /** The notes run on a schedule. */
  crons: CronSchedule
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
export const qvarchTools = (c: ToolCtx): McpTool[] => modelMask.tools([...notesTools(c), ...knowledgeTools(c), ...runTools(c), ...cronTools(c), ...workTools(c), ...shellTools(c), ...dbTools(c)])
