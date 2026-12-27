import { stampedId } from './id'
import { HTTP_AUTH, newAuth, type HttpAuth } from './httpAuth'
import { statusIn, type HttpCheck, type HttpCheckResult } from './httpChecks'
import type { HttpExample } from './httpExamples'
import { feedEndText, type HttpFeed } from './httpFeed'
import type { HttpSocket } from './httpSocket'
import { fill, fillJson, type HttpKV } from './httpFill'
import { HTTP_SWITCHES, type HttpOptions, type HttpSwitch } from './httpOptions'
import type { HttpChainRun } from './httpChainPlan'
import { graphqlChanges, graphqlDraft, graphqlErrors, graphqlPayload } from './graphql/document'

export { fill, jsonSample, kv, type HttpKV } from './httpFill'
export { HTTP_AUTH, HTTP_AUTH_TYPES, newAuth, type HttpAuth, type HttpAuthType } from './httpAuth'

/**
 * HTTP — a small Postman: requests in folders, variables `{{name}}`, requests and a script run before a request
 * (a token → a variable), a script that works on the response (filter, sort, count…).
 */
/** QUERY — the new safe method with a body (a search that does not fit into a URL). */
export const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'QUERY', 'HEAD', 'OPTIONS'] as const
export type HttpMethod = (typeof HTTP_METHODS)[number]
/** The methods that send no body. */
export const BODILESS_METHODS: ReadonlySet<HttpMethod> = new Set(['GET', 'HEAD'])
/** Each method's colour (the list shows every one in its own). */
export const METHOD_COLOR: Record<HttpMethod, string> = {
  GET: 'var(--up-fg)',
  POST: 'var(--warn-fg)',
  PUT: 'var(--info-fg)',
  PATCH: 'var(--info-fg)',
  DELETE: 'var(--down-fg)',
  QUERY: 'var(--cyan-text)',
  HEAD: 'var(--muted)',
  OPTIONS: 'var(--muted)',
}
/** For every request: the User-Agent, more headers, the time limit. A request's own header wins. */
export interface HttpSettings {
  userAgent: string
  headers: HttpKV[]
  timeoutSec: number
  /** The runs and their answers are kept (encrypted, within limits). */
  history?: boolean
}
export const DEFAULT_HTTP_SETTINGS: HttpSettings = { userAgent: 'Qvarch-HTTP/1.0', headers: [], timeoutSec: 60, history: true }

export const HTTP_BODY_MODES = ['none', 'json', 'graphql', 'raw', 'urlencoded', 'form', 'file'] as const
export type HttpBodyMode = (typeof HTTP_BODY_MODES)[number]
export interface HttpBody {
  mode: HttpBodyMode
  /** json / raw text, a GraphQL document. */
  text: string
  /** GraphQL: the variables (a JSON object as text), the operation to run when there are several. */
  variables?: string
  operation?: string
  /** The Content-Type of a raw body. */
  rawType: string
  /** urlencoded / form-data rows. */
  rows: HttpKV[]
  /** The file sent as the body: its path. */
  file?: string
}
export interface HttpRequest {
  id: string
  type: 'request'
  name: string
  method: HttpMethod
  url: string
  params: HttpKV[]
  headers: HttpKV[]
  auth: HttpAuth
  body: HttpBody
  /** Run before this one: other requests (by id, in order), then the script. */
  pre: { requests: string[]; script: string }
  /** Works on the response; its `return` value is shown. */
  post: string
  /** What its answer is checked for, without code. */
  checks?: HttpCheck[]
  /** How it is sent (what is not set — the folders'). */
  options?: HttpOptions
  /** Its answers kept by name. */
  examples?: HttpExample[]
  /** What it sends when its address is a WebSocket's. */
  socket?: HttpSocket
}
export interface HttpFolder {
  id: string
  type: 'folder'
  name: string
  open?: boolean
  /** When its chain stops: "error" and statuses — 4xx, 5xx, 401, 400-404 (comma separated); empty — never. */
  stopOn?: string
  /** What its requests take from it (the nearer folder's wins; none — nothing set here). */
  auth?: HttpAuth
  headers?: HttpKV[]
  /** Scripts run around each of its requests: before it, over its answer. */
  pre?: string
  post?: string
  /** How its requests are sent. */
  options?: HttpOptions
  /** Its run: a data table, the tries of a failed step. */
  run?: HttpChainRun
  children: HttpNode[]
}
export type HttpNode = HttpRequest | HttpFolder
/** An environment (a stand): its own values over the common variables. */
export interface HttpEnv {
  id: string
  name: string
  vars: HttpKV[]
  /** A live stand: changing requests go only after the person's yes. */
  protected?: boolean
}
export interface HttpDoc {
  v: 1
  items: HttpNode[]
  /** Variables `{{name}}` — set here or by the scripts (qa.set). */
  vars: HttpKV[]
  envs?: HttpEnv[]
  /** The environment picked (its id); none — the common variables only. */
  env?: string
  settings?: HttpSettings
}

export interface HttpResponse {
  status: number
  statusText: string
  headers: Array<[string, string]>
  body: string
  /** ms */
  time: number
  size: number
  url: string
  /** Its bytes, kept by the main process under this id (to be saved, shown as a picture). */
  raw?: string
  /** The bytes are no text. */
  binary?: boolean
  /** It came as messages (an event stream, a WebSocket). */
  feed?: HttpFeed
}
export interface HttpRunStep {
  name: string
  method: HttpMethod
  url: string
  status?: number
  time?: number
  error?: string
}
export interface HttpRunResult {
  response?: HttpResponse
  /** What the post script returned (any JSON-able value). */
  result?: unknown
  hasResult: boolean
  /** The request's checks over its answer (none — it has none). */
  checks?: HttpCheckResult[]
  logs: string[]
  /** The variables its scripts changed: the new values (the ones left as they were are not here). */
  vars: Record<string, string>
  /** The environment it ran in: the variables it set go there. */
  env?: string
  /** The requests run before this one. */
  chain: HttpRunStep[]
  /** What the answer itself names as errors, its status aside (GraphQL). */
  answerErrors?: string[]
  /** It went in the name of the person signed in on the site in the built-in browser. */
  session?: { host: string; who?: string }
  /** Not sent: no one is signed in there — the address to sign in at. */
  signIn?: string
  error?: string
  /** Where it failed: the pre script, a pre request, the request, the post script. */
  stage?: 'pre' | 'chain' | 'request' | 'post'
  /** Not sent: a protected environment wants the person's yes (the question). */
  needsYes?: string
}

/** What a chain stops on by default: no answer / a script error, and any 4xx / 5xx answer. */
export const DEFAULT_STOP_ON = 'error, 4xx, 5xx'
/** Why a step stops its chain (by the folder's stopOn), or nothing. */
export function stopReason(spec: string, out: HttpRunResult): string | undefined {
  const parts = spec.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean)
  if (out.error && parts.includes('error')) return out.error
  if (out.response?.feed?.ended === 'error' && parts.includes('error')) return feedEndText(out.response.feed)
  if (out.answerErrors?.length && parts.includes('error')) return `ошибка в ответе: ${out.answerErrors[0]}`
  const failed = out.checks?.find((c) => !c.ok)
  if (failed && parts.includes('check')) return `проверка не прошла: ${failed.label}`
  const s = out.response?.status
  if (s === undefined) return undefined
  return statusIn(parts.join(','), s) ? `ответ ${s}` : undefined
}

export const httpId = stampedId
export function newRequest(name = 'Новый запрос'): HttpRequest {
  return {
    id: httpId(),
    type: 'request',
    name,
    method: 'GET',
    url: '',
    params: [],
    headers: [],
    auth: newAuth(),
    body: { mode: 'none', text: '', rawType: 'text/plain', rows: [] },
    pre: { requests: [], script: '' },
    post: '',
  }
}
export const newFolder = (name = 'Новая папка'): HttpFolder => ({ id: httpId(), type: 'folder', name, open: true, children: [] })

/** Every request of a tree, with its folder path. */
export function allRequests(items: HttpNode[], path: string[] = []): Array<{ req: HttpRequest; path: string[] }> {
  const out: Array<{ req: HttpRequest; path: string[] }> = []
  for (const n of items) {
    if (n.type === 'request') out.push({ req: n, path })
    else out.push(...allRequests(n.children, [...path, n.name]))
  }
  return out
}
export function findNode(items: HttpNode[], id: string): HttpNode | undefined {
  for (const n of items) {
    if (n.id === id) return n
    if (n.type === 'folder') {
      const f = findNode(n.children, id)
      if (f) return f
    }
  }
  return undefined
}

/** The request as a cURL command (variables filled). */
export function toCurl(r: HttpRequest, vars: Record<string, string>, settings?: HttpSettings): string {
  const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`
  const url = buildUrl(r, vars)
  const parts = [`curl -X ${r.method} ${q(url)}`]
  for (const [k, v] of buildHeaders(r, vars, settings)) parts.push(`-H ${q(`${k}: ${v}`)}`)
  parts.push(...BODY_MODES[r.body.mode].curl(r.body, vars).map(([flag, arg]) => `${flag} ${q(arg)}`))
  return parts.join(' \\\n  ')
}
/** The URL with the on params (and the authorization's) added, variables filled — before its #part, if it has one. */
export function buildUrl(r: HttpRequest, vars: Record<string, string>): string {
  const base = fill(r.url.trim(), vars)
  const pairs = [...r.params.filter((p) => p.on && p.key).map((p) => [fill(p.key, vars), fill(p.value, vars)]), ...(HTTP_AUTH[r.auth.type].params?.(r.auth, vars) ?? [])]
  const ps = pairs.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
  if (!ps.length) return base
  const hashAt = base.indexOf('#')
  const address = hashAt < 0 ? base : base.slice(0, hashAt)
  return `${address}${address.includes('?') ? '&' : '?'}${ps.join('&')}${base.slice(address.length)}`
}
/** The headers to send: the on rows, the auth, a Content-Type for the body mode (unless set by hand). */
export function buildHeaders(r: HttpRequest, vars: Record<string, string>, settings?: HttpSettings): Array<[string, string]> {
  const out: Array<[string, string]> = r.headers.filter((h) => h.on && h.key).map((h) => [fill(h.key, vars), fill(h.value, vars)])
  const has = (k: string) => out.some(([x]) => x.toLowerCase() === k)
  // the global ones go under the request's own
  for (const h of settings?.headers ?? []) if (h.on && h.key && !has(fill(h.key, vars).toLowerCase())) out.push([fill(h.key, vars), fill(h.value, vars)])
  if (settings?.userAgent && !has('user-agent')) out.push(['User-Agent', fill(settings.userAgent, vars)])
  for (const [k, v] of HTTP_AUTH[r.auth.type].headers(r.auth, vars)) if (!has(k.toLowerCase())) out.push([k, v])
  const contentType = BODY_MODES[r.body.mode].contentType(r.body)
  if (contentType && !has('content-type')) out.push(['Content-Type', contentType])
  return out
}

/** A file to send: its name and its bytes. */
export interface BodyFile {
  name: string
  data: Blob
}
/** The on rows of a form body, variables filled; the third — the value is a file's path. */
const formRows = (b: HttpBody, vars: Record<string, string>): Array<[string, string, boolean]> =>
  b.rows.filter((x) => x.on && x.key).map((x) => [fill(x.key, vars), fill(x.value, vars), !!x.file])
/** A file opened for the body by its path (the caller opens every one of `files`). */
function opened(files: ReadonlyMap<string, BodyFile> | undefined, path: string): BodyFile {
  const f = files?.get(path)
  if (!f) throw new Error(`Файл не прочитан: ${path || 'не выбран'}`)
  return f
}

/** How a body mode is named, sent and written as cURL. */
interface BodyModeRule {
  label: string
  /** The body is a text (else rows). */
  isText: boolean
  /** The Content-Type it is sent with unless one is set by hand (undefined — none). */
  contentType: (b: HttpBody) => string | undefined
  /** It brings its own Content-Type (multipart with its boundary, set by fetch): one set by hand is dropped. */
  ownContentType?: boolean
  /** The paths of the files it sends, variables filled (undefined — it sends none). */
  files?: (b: HttpBody, vars: Record<string, string>) => string[]
  /** The body as fetch sends it, variables filled; throws when a JSON body is not JSON. */
  encode: (b: HttpBody, vars: Record<string, string>, files?: ReadonlyMap<string, BodyFile>) => string | FormData | Blob | undefined
  /** The method it goes by: one with no body is changed to it, or refused. */
  method?: HttpMethod
  /** By such a body, may the request change the server's data (none — the method alone says). */
  changes?: (b: HttpBody, vars: Record<string, string>) => boolean
  /** The errors an answer to it names (its status may be 200). */
  answerErrors?: (text: string) => string[]
  /** With no authorization set it goes in the name of whoever is signed in in the built-in browser. */
  browserLogin?: boolean
  /** Its cURL arguments: [flag, value]. */
  curl: (b: HttpBody, vars: Record<string, string>) => Array<[string, string]>
}
export const BODY_MODES: Record<HttpBodyMode, BodyModeRule> = {
  none: { label: 'Нет', isText: false, contentType: () => undefined, encode: () => undefined, curl: () => [] },
  json: {
    label: 'JSON',
    isText: true,
    contentType: () => 'application/json',
    encode: (b, vars) => {
      const text = fillJson(b.text, vars)
      try {
        JSON.parse(text || 'null')
      } catch (e) {
        throw new Error(`Тело — не JSON: ${e instanceof Error ? e.message : String(e)}`)
      }
      return text
    },
    curl: (b, vars) => [['--data-raw', fillJson(b.text, vars)]],
  },
  graphql: {
    label: 'GraphQL',
    isText: true,
    contentType: () => 'application/json',
    method: 'POST',
    changes: graphqlChanges,
    answerErrors: graphqlErrors,
    browserLogin: true,
    encode: (b, vars) => JSON.stringify(graphqlPayload(b, vars)),
    curl: (b, vars) => [['--data-raw', graphqlDraft(b, vars)]],
  },
  raw: { label: 'Текст', isText: true, contentType: (b) => b.rawType || undefined, encode: (b, vars) => fill(b.text, vars), curl: (b, vars) => [['--data-raw', fill(b.text, vars)]] },
  urlencoded: {
    label: 'x-www-form-urlencoded',
    isText: false,
    contentType: () => 'application/x-www-form-urlencoded',
    encode: (b, vars) => new URLSearchParams(formRows(b, vars).map(([k, v]) => [k, v])).toString(),
    curl: (b, vars) => formRows(b, vars).map(([k, v]) => ['--data-urlencode', `${k}=${v}`]),
  },
  form: {
    label: 'form-data',
    isText: false,
    contentType: () => undefined,
    ownContentType: true,
    files: (b, vars) => formRows(b, vars).flatMap(([, v, isFile]) => (isFile ? [v] : [])),
    encode: (b, vars, files) => {
      const fd = new FormData()
      for (const [k, v, isFile] of formRows(b, vars)) {
        if (isFile) fd.append(k, opened(files, v).data, opened(files, v).name)
        else fd.append(k, v)
      }
      return fd
    },
    curl: (b, vars) => formRows(b, vars).map(([k, v, isFile]) => ['-F', `${k}=${isFile ? '@' : ''}${v}`]),
  },
  file: {
    label: 'Файл',
    isText: false,
    // (the file's own type — the blob brings it)
    contentType: () => undefined,
    files: (b, vars) => [fill(b.file ?? '', vars)],
    encode: (b, vars, files) => opened(files, fill(b.file ?? '', vars)).data,
    curl: (b, vars) => [['--data-binary', `@${fill(b.file ?? '', vars)}`]],
  },
}
/** A yes / no option when nobody sets it, for a request by such a body. */
export const switchDefault = (k: HttpSwitch, mode: HttpBodyMode): boolean => (k === 'cookies' && !!BODY_MODES[mode].browserLogin) || HTTP_SWITCHES[k].byDefault
/** A request (its folders' options in it) with no authorization set takes the built-in browser's. */
export const takesBrowserLogin = (r: HttpRequest): boolean => r.options?.cookies ?? switchDefault('cookies', r.body.mode)
/** A body's kind picked: a method that would not send it gives way. */
export function pickBodyMode(r: HttpRequest, mode: HttpBodyMode): void {
  r.body.mode = mode
  const { method } = BODY_MODES[mode]
  if (method && BODILESS_METHODS.has(r.method)) r.method = method
}
/** The collection a first start makes: empty. */
export function emptyHttpDoc(): HttpDoc {
  return { v: 1, items: [], vars: [] }
}
