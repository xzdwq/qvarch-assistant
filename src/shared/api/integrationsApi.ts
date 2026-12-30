import type { JiraFacets, JiraIssue, JiraListItem, JiraListQuery, JiraState, JiraVersion, VersionTask } from '../jira'
import type { HttpHistoryItem } from '../httpAnswer'
import type { ChainEnd, ChainPlan, ChainStep } from '../httpChainPlan'
import type { FeedNews } from '../httpFeed'
import type { OAuthConfig, TokenAct } from '../httpOauth'
import type { HttpDoc, HttpFolder, HttpKV, HttpRequest, HttpRunResult } from '../http'
import type { SshApi, SshEventArgs } from '../ssh/api'
import type { TermAlert, TermConfig, TermSession } from '../terminal'
import type { OutlookState } from '../outlook'

/** The AI clients Qvarch can set itself up in: Claude Desktop (its config file), Claude Code (its own command). */
export type McpClient = 'desktop' | 'code'
export interface McpInfoView {
  on: boolean
  port: number
  token: string
  url: string
  listening: boolean
  error?: string
  bridge: string
  exe: string
}

/** Integrations: Outlook, Jira, the terminal and SSH, the HTTP client, the MCP server. */
export interface QaIntegrationsApi {
  /** Outlook / Teams (Microsoft Graph): meetings → blocks, the Teams status → a call signal. */
  outlookState(): Promise<OutlookState>
  onOutlook(cb: (s: OutlookState) => void): () => void
  outlookLogin(): Promise<void>
  outlookLogout(): Promise<void>
  outlookSync(): Promise<void>
  // ---------- Jira ----------
  jiraState(): Promise<JiraState>
  onJira(cb: (s: JiraState) => void): () => void
  /** Opens the Atlassian sign-in in the browser; resolves when connected. */
  jiraLogin(): Promise<void>
  jiraLogout(): Promise<void>
  jiraSync(): Promise<void>
  jiraSetSecret(secret: string): Promise<void>
  /** Time per task key (Jira or own) over every day, ms. */
  jiraTracked(): Promise<Record<string, number>>
  /** Per task key: its blocks on the timeline (any day, the planned ones too). */
  jiraWorked(): Promise<Record<string, Array<{ day: string; id: string; start: number; end: number }>>>
  /**
   * A page of the open Jira tasks matching a search (no descriptions). `query` — the task list's filters and sort
   * (without it: the old order — by project and due date / for picking).
   */
  jiraFind(q: string, offset: number, limit: number, mode?: 'list' | 'pick', query?: JiraListQuery): Promise<{ items: JiraListItem[]; total: number; found: number; facets: JiraFacets }>
  /** A page of the Jira releases of the projects (unreleased first). */
  jiraVersions(q: string, offset: number, limit: number): Promise<{ items: JiraVersion[]; total: number; unreleased: number }>
  /** The tasks of a Jira release. */
  jiraVersionIssues(id: string): Promise<VersionTask[]>
  /** One Jira task in full (with its description). */
  jiraIssue(key: string): Promise<JiraIssue | undefined>
  // ---------- terminal ----------
  /** Терминал: shells that live until the app quits. */
  termCreate(cwd?: string): Promise<TermSession>
  /** A shell on an SSH server in a new tab (its connection made first: `ssh('connect', …)` asks for a password). */
  termCreateSsh(sessionId: string): Promise<TermSession>
  /** SSH: the saved sessions, the file explorer, the transfers (see SshApi). */
  ssh<K extends keyof SshApi>(m: K, ...a: Parameters<SshApi[K]>): Promise<Awaited<ReturnType<SshApi[K]>>>
  /** SSH's news by name (SshEvents): sessions, transfers, a connection closed. */
  onSsh(cb: (...e: SshEventArgs) => void): () => void
  termWrite(id: string, data: string): void
  termResize(id: string, cols: number, rows: number): void
  termKill(id: string): Promise<void>
  /** A shell that ended started again in its tab (its folder, the environment read anew). */
  termRestart(id: string): Promise<void>
  termRename(id: string, title: string): Promise<void>
  /** A shell's output so far (a pane drawing it again) and the size it was printed at. */
  termReplay(id: string): Promise<{ buf: string; upto: number; cols: number; rows: number }>
  /** Every variable's value for a shell (or its error). */
  termValues(id?: string): Promise<Record<string, { value?: string; error?: string }>>
  /** The reactions' notices (and why they are paused, if they are). */
  termAlerts(): Promise<{ list: TermAlert[]; watchError: string }>
  /** Closes a notice (none given — every one). */
  termDismiss(id?: string): Promise<void>
  termList(): Promise<TermSession[]>
  termDirs(path: string): Promise<string[]>
  termConfig(): Promise<TermConfig>
  termSetConfig(c: Partial<TermConfig>): Promise<TermConfig>
  /** The settings changed not by the window (an agent did it). */
  onTermConfig(cb: (c: TermConfig) => void): () => void
  /** A preset's command worked out for a shell (its folder, branch…, ask(…) → the answers); its own script (if any) written to a file — `{{ script }}`. */
  termRender(id: string, cmd: string, answers: Record<string, string>, script?: string): Promise<{ text: string; empty: string[] }>
  /** A shell's output; `end` — how much it has sent so far, this included. */
  onTermData(cb: (id: string, data: string, end: number) => void): () => void
  onTermState(cb: (list: TermSession[]) => void): () => void
  onTermAlerts(cb: (p: { list: TermAlert[]; watchError: string }) => void): () => void
  // ---------- HTTP ----------
  /** HTTP: the collection (a test one on the first start), saving it, running a request. */
  httpLoad(): Promise<HttpDoc>
  httpSave(doc: HttpDoc): Promise<void>
  /**
   * `ask` — the person is here: a sign-in page may be shown for a token; `sure` — they said yes to changing requests
   * in a protected environment (without it such a run answers `needsYes`, nothing sent); `watch` — an answer that comes
   * as messages is told as it comes (`onHttpFeed`) and goes on till it is stopped (`limited` — to its limits, as an unwatched one).
   */
  httpRun(req: HttpRequest, doc: HttpDoc, runId?: string, by?: { ask?: boolean; sure?: boolean; watch?: boolean; limited?: boolean }): Promise<HttpRunResult>
  /** An OAuth token of the picked environment: what is kept (until when; 0 — no end), got now, forgotten. */
  httpToken(act: TokenAct, oauth: OAuthConfig, doc: HttpDoc): Promise<{ expires: number } | undefined>
  /** A folder's requests in order, in the main process (goes on whatever the window shows); steps come as events. */
  httpChain(plan: ChainPlan, doc: HttpDoc, runId: string, by?: { sure?: boolean }): Promise<ChainEnd>
  onHttpFeed(cb: (runId: string, news: FeedNews) => void): () => void
  /** A message into a run's open WebSocket (variables filled); a protected environment wants a yes — the question. */
  httpSend(runId: string, text: string, sure?: boolean): Promise<string | undefined>
  /** Stops a run / a chain: an open stream ends with what has come, a request on its way is cut off. */
  httpAbort(runId: string): Promise<void>
  onHttpChain(cb: (runId: string, step: ChainStep) => void): () => void
  /** A chain recorded in the browser → a folder on top of the collection, its variables set. */
  httpImport(folder: HttpFolder, vars: HttpKV[]): Promise<void>
  /** A request's kept runs, the latest first. */
  httpHistory(request: string): Promise<HttpHistoryItem[]>
  /** A kept run as it was shown (gone — undefined). */
  httpHistoryOpen(request: string, id: string): Promise<HttpRunResult | undefined>
  /** The kept runs forgotten: a request's, or all. */
  httpHistoryClear(request?: string): Promise<void>
  /** An answer's bytes by its `raw`; not kept any more — an error in words. */
  httpBytes(request: string, raw: string): Promise<Uint8Array>
  /** The answer saved byte for byte where the person says: the path, or undefined. */
  httpSaveAnswer(request: string, raw: string, name: string): Promise<string | undefined>
  /** A file picked to be sent: its path. */
  httpPickFile(): Promise<string | undefined>
  // ---------- MCP ----------
  /** The AI assistants' server (MCP): its settings, the clients set up. */
  mcpInfo(): Promise<McpInfoView>
  mcpSet(patch: { on?: boolean; port?: number; newToken?: boolean }): Promise<McpInfoView>
  mcpInstall(client: McpClient): Promise<string>
  /** The main process asks the window to do something with the notes (for an AI tool). */
  onMcpCall(cb: (id: string, op: string, args: Record<string, unknown>) => void): () => void
  mcpReply(id: string, ok: boolean, value: unknown): void
  /** The window listens to the asks now (opened, loaded anew): what waits for the person is asked of it. */
  mcpReady(): void
}
