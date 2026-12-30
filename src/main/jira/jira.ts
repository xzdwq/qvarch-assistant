import type { TaskNow } from '../extensions/appHost'
import { fieldIds, lastStatusChange, pickField, type JiraField } from './issueNow'
import { JIRA_KEY, type JiraComment, type JiraFacets, type JiraIssue, type JiraListItem, type JiraListQuery, type JiraState, type JiraVersion, type VersionTask } from '../../shared/jira'
import { JiraApi } from './jiraApi'
import { JiraAuth } from './jiraAuth'
import { JIRA_ISSUE_FIELDS, jiraIssueFrom, parentFieldsOf, validProjectKeys } from './jiraIssueMapping'
import { fetchAncestors } from './jiraAncestors'
import { findIssues, findVersions, withoutDescription } from './jiraQueries'
import { JiraSignIn } from './jiraSignIn'
import { JiraStorage, type JiraCache } from './jiraStorage'

const SYNC_MS = 10 * 60_000
/** Only a task's key or number goes into an address. */
function checkKeyOrId(v: string): void {
  if (!JIRA_KEY.test(v) && !/^\d{1,12}$/.test(v)) throw new Error(`Не ключ задачи: ${v}`)
}

/** Every task of the projects that is not done (a safety cap only). */
const ALL_LIMIT = 5000
/** The releases are asked again after this long. */
const VERSIONS_TTL_MS = 5 * 60_000
/** A task's comments read at most (a long discussion — its latest ones: what was decided last). */
const COMMENTS_MAX = 100

export interface JiraConfig {
  clientId?: string
  projects: string[]
  /** Preferred site (several Atlassian sites may be accessible). */
  site?: string
  /** How often the issues are fetched, minutes. */
  syncMin?: number
}

/**
 * Jira Cloud over OAuth 2.0 (3LO) with the user's own Atlassian app: sign-in in the browser, a one-off
 * local callback, tokens refreshed automatically. Secrets (client secret, tokens) are encrypted with
 * the OS (safeStorage / DPAPI) and never leave this machine; the issue cache is plain JSON.
 */
export class Jira {
  private readonly storage: JiraStorage
  private readonly auth: JiraAuth
  private readonly api: JiraApi
  private readonly signIn = new JiraSignIn()
  private cache: JiraCache
  private syncing = false
  /** The sync going on: asked again meanwhile — the same one is waited for. */
  private going?: Promise<void>
  private error?: string
  /** When the last error came (the list shows it beside the last good sync). */
  private errorAt?: number
  private timer?: NodeJS.Timeout
  private liteCache?: { from: JiraIssue[]; list: JiraIssue[] }
  private versionsCache?: { at: number; list: JiraVersion[] }

  constructor(
    root: string,
    private config: () => JiraConfig,
    private onChange: (s: JiraState) => void,
  ) {
    this.storage = new JiraStorage(root)
    this.cache = this.storage.readCache()
    this.auth = new JiraAuth(this.storage, () => this.config().clientId)
    this.api = new JiraApi(this.auth, () => this.cache.cloudId)
  }

  // ---------- state ----------

  state(): JiraState {
    const cfg = this.config()
    return {
      configured: !!cfg.clientId && this.auth.hasClientSecret,
      hasSecret: this.auth.hasClientSecret,
      // (QA_SNAP_JIRA — the pictures of development: the cached tasks without signing in)
      connected: (this.auth.signedIn || (!!process.env.QA_SNAP && process.env.QA_SNAP_JIRA === '1')) && !!this.cache.cloudId,
      account: this.cache.account,
      siteUrl: this.cache.siteUrl,
      syncing: this.syncing,
      syncedAt: this.cache.syncedAt,
      error: this.error,
      errorAt: this.error ? this.errorAt : undefined,
      // the windows get the list without the descriptions (they are asked for one task at a time)
      issues: this.lite(),
    }
  }
  /** The tasks without descriptions (made again only when the list changed). */
  private lite(): JiraIssue[] {
    if (this.liteCache?.from !== this.cache.issues) this.liteCache = { from: this.cache.issues, list: this.cache.issues.map(withoutDescription) }
    return this.liteCache.list
  }
  private changed(): void {
    this.onChange(this.state())
  }

  // ---------- releases (fix versions) ----------

  /** The releases of every project in the settings (kept for 5 minutes). */
  private async versions(): Promise<JiraVersion[]> {
    if (this.versionsCache && Date.now() - this.versionsCache.at < VERSIONS_TTL_MS) return this.versionsCache.list
    const list: JiraVersion[] = []
    for (const p of validProjectKeys(this.config().projects)) list.push(...(await this.api.projectVersions(p)))
    this.versionsCache = { at: Date.now(), list }
    return list
  }
  /** A page of the releases matching a search: the unreleased first, then the released ones. */
  async findVersions(q: string, offset: number, limit: number): Promise<{ items: JiraVersion[]; total: number; unreleased: number }> {
    return findVersions(await this.versions(), q, offset, limit)
  }
  /** Every task in a release (any status). */
  async versionIssues(id: string): Promise<VersionTask[]> {
    if (!/^\d+$/.test(id)) return []
    return this.api.search(`fixVersion = ${id}`, ['summary'], 5000, (key, fields) => ({ key, summary: String(fields.summary ?? '') }))
  }

  // ---------- tasks ----------

  /** Every task known here: the open ones, then the parents above them (each once). */
  all(): JiraIssue[] {
    const open = new Set(this.cache.issues.map((i) => i.key))
    return [...this.cache.issues, ...(this.cache.parents ?? []).filter((p) => !open.has(p.key))]
  }
  private issueListeners: Array<() => void> = []
  /** Told when the list of tasks is another one (a sync done, signed out). */
  onIssues(cb: () => void): void {
    this.issueListeners.push(cb)
  }
  private issuesChanged(): void {
    for (const cb of this.issueListeners) cb()
  }
  /** One task in full (with its description). */
  issue(key: string): JiraIssue | undefined {
    return this.cache.issues.find((i) => i.key === key)
  }
  /**
   * A task as it is in Jira at this moment, by its key or number, with its last change of status; Jira does not
   * answer — as the sync knew it (`stale`); none — no such task.
   */
  async issueNow(keyOrId: string): Promise<TaskNow | undefined> {
    checkKeyOrId(keyOrId)
    try {
      this.needConnection()
      const { fields, toIssue } = await this.issueMapping()
      const r = await this.api.issueNow(keyOrId, fields, true)
      const statusChange = lastStatusChange(r?.changelog, this.cache.account?.accountId)
      return r && { ...toIssue(r.key, r.fields), ...(statusChange ? { statusChange } : {}) }
    } catch (e) {
      const known = this.issue(keyOrId)
      if (!known) throw e
      return { ...known, stale: true }
    }
  }
  /** Any field of a task by its name or id, as Jira has it now (empty — null). */
  async fieldNow(keyOrId: string, field: string): Promise<unknown> {
    checkKeyOrId(keyOrId)
    this.needConnection()
    const ids = fieldIds((this.fieldsCache ??= await this.api.fields()), field)
    const r = await this.api.issueNow(keyOrId, ids, false)
    if (!r) throw new Error(`Нет задачи ${keyOrId}`)
    return pickField(ids, r.fields)
  }
  private fieldsCache?: JiraField[]
  private needConnection(): void {
    if (!this.state().connected) throw new Error('Jira не подключена')
  }
  /** A task's latest comments from Jira now, oldest first (throws when Jira is not reachable — the reader is told why). */
  async comments(key: string): Promise<{ list: JiraComment[]; total: number }> {
    if (!JIRA_KEY.test(key)) throw new Error(`Не ключ задачи: ${key}`)
    this.needConnection()
    return this.api.comments(key, COMMENTS_MAX)
  }
  /** A page of the open tasks that match a search — by project, then due date and state; without the descriptions. */
  find(q: string, offset: number, limit: number, mode: 'list' | 'pick' = 'list', query?: JiraListQuery): { items: JiraListItem[]; total: number; found: number; facets: JiraFacets } {
    return findIssues(this.cache.issues, { q, offset, limit, mode, query, today: new Date().toLocaleDateString('sv-SE'), parents: this.cache.parents ?? [] })
  }

  // ---------- the sync timer ----------

  start(): void {
    if (this.state().connected) void this.sync()
    this.schedule()
  }
  /** (Re)starts the timer — at start and when the interval is changed in the settings. */
  schedule(): void {
    clearInterval(this.timer)
    const ms = Math.max(1, this.config().syncMin ?? SYNC_MS / 60_000) * 60_000
    this.timer = setInterval(() => this.state().connected && void this.sync(), ms)
  }
  stop(): void {
    clearInterval(this.timer)
    this.signIn.close()
  }

  // ---------- sign-in ----------

  setSecret(secret: string): void {
    this.auth.setClientSecret(secret)
    this.changed()
  }
  /** Opens the Atlassian consent page; resolves once the local callback got the code and the tokens. */
  async login(): Promise<void> {
    const clientId = this.config().clientId
    if (!clientId || !this.auth.hasClientSecret) throw new Error('Укажите Client ID и Secret в настройках')
    try {
      await this.signIn.run(clientId, (code) => this.exchange(code))
    } catch (e) {
      // (a sign-in started again in its place: the new one tells how it went)
      if (!this.signIn.busy) {
        this.error = (e as Error).message
        this.changed()
      }
      throw e
    }
    this.error = undefined
    this.changed()
    void this.sync()
  }
  /** The code exchanged for tokens; the site (cloud id) this token works for and the account remembered. */
  private async exchange(code: string): Promise<void> {
    await this.auth.exchangeCode(code)
    const sites = await this.api.accessibleSites()
    const want = this.config().site?.replace(/\/+$/, '')
    const site = sites.find((s) => s.url === want) ?? sites.find((s) => s.scopes.some((x) => x.includes('jira'))) ?? sites[0]
    if (!site) throw new Error('Нет доступных сайтов Jira для этого входа')
    this.cache.cloudId = site.id
    this.cache.siteUrl = site.url
    const me = await this.api.myself()
    this.cache.account = me ? { accountId: me.accountId, name: me.displayName } : undefined
    this.storage.writeCache(this.cache)
  }
  logout(): void {
    this.auth.forgetTokens()
    this.cache = { issues: [] }
    this.storage.writeCache(this.cache)
    this.error = undefined
    this.changed()
    this.issuesChanged()
  }

  // ---------- sync ----------

  /** The site's own parent fields (id → schema), found once a run (none found, an error — Jira's `parent` alone). */
  private parentFieldsCache?: Record<string, string>
  private async parentFields(): Promise<Record<string, string>> {
    if (!this.parentFieldsCache) this.parentFieldsCache = parentFieldsOf(await this.api.fields().catch(() => []))
    return this.parentFieldsCache
  }

  /** The fields a task is asked with and how they become the app's task (the site's own parent fields included). */
  private async issueMapping(): Promise<{ fields: string[]; toIssue: (key: string, f: Record<string, any>) => JiraIssue }> {
    const parentFields = await this.parentFields()
    return { fields: [...JIRA_ISSUE_FIELDS, ...Object.keys(parentFields)], toIssue: (key, f) => jiraIssueFrom(key, f, this.cache.account?.accountId, parentFields) }
  }

  /** Every task of the projects that is not done (mine among them); done when the list is here. */
  sync(): Promise<void> {
    return (this.going ??= this.syncAll().finally(() => (this.going = undefined)))
  }
  /** (signed in again while it went on: that sign-in's own list is still to be fetched) */
  private async syncAll(): Promise<void> {
    let cache: JiraCache
    do {
      cache = this.cache
      await this.syncOnce()
    } while (cache !== this.cache)
  }
  private async syncOnce(): Promise<void> {
    if (!this.cache.cloudId) return
    const projects = validProjectKeys(this.config().projects)
    if (!projects.length) return
    this.syncing = true
    this.changed()
    // signed out (or in again) meanwhile — another cache: what this sync brings is of no use then
    const cache = this.cache
    try {
      const { fields, toIssue } = await this.issueMapping()
      const open = await this.api.search(`project in (${projects.join(',')}) AND statusCategory != Done ORDER BY updated DESC`, fields, ALL_LIMIT, toIssue)
      const byKey = new Map<string, JiraIssue>()
      for (const i of open) byKey.set(i.key, i)
      cache.issues = [...byKey.values()]
      // the tree's upper levels: the parents not among the tasks (done, of other projects, above the epics)
      cache.parents = (
        await fetchAncestors(cache.issues, (k) => byKey.has(k), (keys) => this.api.search(`key in (${keys.join(',')})`, fields, keys.length, toIssue))
      ).map(withoutDescription)
      if (cache !== this.cache) return
      cache.syncedAt = Date.now()
      this.error = undefined
      this.storage.writeCache(cache)
      this.issuesChanged()
    } catch (e) {
      if (cache !== this.cache) return
      this.error = e instanceof Error ? e.message : String(e)
      this.errorAt = Date.now()
      console.warn('[jira] sync:', this.error)
    } finally {
      this.syncing = false
      this.changed()
    }
  }
}
