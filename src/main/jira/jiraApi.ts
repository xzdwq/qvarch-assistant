import type { JiraComment, JiraVersion } from '../../shared/jira'
import { adfToMarkdown } from '../../shared/adf'
import type { JiraField } from './issueNow'
import { ATLASSIAN_API, requestWithRetry, type JiraAuth } from './jiraAuth'

/** A JQL search page as Jira returns it. */
interface SearchPage<I> {
  issues: I[]
  nextPageToken?: string
  isLast?: boolean
}
/** Jira refused a request: its answer's status. */
export class JiraHttpError extends Error {
  constructor(
    readonly status: number,
    text: string,
  ) {
    super(`Jira ${status}: ${text.slice(0, 200)}`)
  }
}
/** An Atlassian site the sign-in may use. */
export interface AtlassianSite {
  id: string
  url: string
  name: string
  scopes: string[]
}

/** Jira Cloud's REST API v3 for the signed-in user, on the site (cloud id) picked at sign-in. */
export class JiraApi {
  constructor(
    private readonly auth: JiraAuth,
    private readonly cloudId: () => string | undefined,
  ) {}

  /** The sites this sign-in works for. */
  async accessibleSites(): Promise<AtlassianSite[]> {
    return (await this.call<AtlassianSite[]>(`${ATLASSIAN_API}/oauth/token/accessible-resources`)) ?? []
  }
  /** Who signed in. */
  myself(): Promise<{ accountId: string; displayName: string } | undefined> {
    return this.call(this.jiraUrl('/rest/api/3/myself'))
  }
  /** Every field of the site: its id, name and schema (a custom one's kind — the site's own parent fields are found by it). */
  async fields(): Promise<Array<JiraField & { schema?: { custom?: string } }>> {
    return (await this.call<Array<JiraField & { schema?: { custom?: string } }>>(this.jiraUrl('/rest/api/3/field'))) ?? []
  }
  /** A project's releases (fix versions). */
  async projectVersions(project: string): Promise<JiraVersion[]> {
    const vs = await this.call<Array<{ id: string; name: string; released?: boolean; archived?: boolean; releaseDate?: string; description?: string }>>(this.jiraUrl(`/rest/api/3/project/${project}/versions`))
    return (vs ?? []).map((v) => ({ id: String(v.id), name: v.name, project, released: !!v.released, archived: !!v.archived, releaseDate: v.releaseDate, description: v.description }))
  }
  /** A task's latest `limit` comments, oldest first (the key — checked by the caller: JIRA_KEY); `total` — all it has. */
  async comments(key: string, limit: number): Promise<{ list: JiraComment[]; total: number }> {
    type Raw = { author?: { displayName?: string }; created?: string; body?: unknown }
    const page = await this.call<{ comments?: Raw[]; total?: number }>(this.jiraUrl(`/rest/api/3/issue/${key}/comment?orderBy=-created&maxResults=${limit}`))
    const list = (page?.comments ?? []).map((c) => ({ author: c.author?.displayName ?? '', created: c.created ? Date.parse(c.created) : 0, text: adfToMarkdown(c.body) })).reverse()
    return { list, total: page?.total ?? list.length }
  }
  /**
   * One task by its key or number, read as it is now (the search may lag behind a change just made); `history` — with
   * its changelog; none — no such task or no access. `keyOrId` — checked by the caller.
   */
  async issueNow(keyOrId: string, fields: string[], history: boolean): Promise<{ key: string; fields: Record<string, any>; changelog?: unknown } | undefined> {
    try {
      return await this.call(this.jiraUrl(`/rest/api/3/issue/${keyOrId}?fields=${encodeURIComponent(fields.join(','))}${history ? '&expand=changelog' : ''}`))
    } catch (e) {
      if (e instanceof JiraHttpError && e.status === 404) return undefined
      throw e
    }
  }
  /** All pages of a JQL search (stops past `limit` found), each issue mapped. */
  async search<T>(jql: string, fields: string[], limit: number, map: (key: string, fields: Record<string, any>) => T): Promise<T[]> {
    const out: T[] = []
    let next: string | undefined
    do {
      const page = await this.call<SearchPage<{ key: string; fields: Record<string, any> }>>(this.jiraUrl('/rest/api/3/search/jql'), {
        jql,
        fields,
        maxResults: 100,
        ...(next ? { nextPageToken: next } : {}),
      })
      for (const it of page?.issues ?? []) out.push(map(it.key, it.fields))
      next = page?.isLast === false ? page.nextPageToken : undefined
    } while (next && out.length < limit)
    return out
  }

  private jiraUrl(path: string): string {
    return `${ATLASSIAN_API}/ex/jira/${this.cloudId()}${path}`
  }
  /** A GET (or a POST with a JSON body) with the access token; 401 — the token is dropped, a new sign-in is asked. */
  private async call<T>(url: string, body?: unknown): Promise<T | undefined> {
    const res = await requestWithRetry(url, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${await this.auth.accessToken()}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (res.status === 401) {
      // revoked / expired refresh: a new sign-in is needed
      this.auth.dropAccessToken()
      throw new Error('Jira: доступ отклонён — войдите заново')
    }
    if (!res.ok) throw new JiraHttpError(res.status, await res.text())
    return (await res.json()) as T
  }
}
