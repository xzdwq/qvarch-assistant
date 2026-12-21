import { allRequests, findNode, HTTP_AUTH_TYPES, HTTP_BODY_MODES, HTTP_METHODS, kv, newFolder, newRequest, type HttpDoc, type HttpFolder, type HttpKV, type HttpMethod, type HttpNode, type HttpRequest, type HttpRunResult } from './http'
import { parentListOf } from './httpCollection'

/**
 * The HTTP section in an agent's hands: the collection as an outline (titles first — a request in full on demand), a
 * request made or changed by a few fields, a run's outcome as text.
 */

const BODY_MAX = 4000
/** Methods that change nothing on the server (a run of one needs no yes). */
export const SAFE_HTTP_METHODS: ReadonlySet<HttpMethod> = new Set(['GET', 'HEAD', 'OPTIONS', 'QUERY'])

/** The collection: a line per folder and request (its id, method, name, address), the variables' names. */
export function httpOutline(doc: Pick<HttpDoc, 'items' | 'vars'>): string {
  const lines: string[] = []
  const walk = (list: HttpNode[], pad: string) => {
    for (const n of list) {
      if (n.type === 'folder') {
        lines.push(`${pad}📁 ${n.name} (${n.id})`)
        walk(n.children, `${pad}  `)
      } else lines.push(`${pad}- ${n.method} ${n.name} — ${n.url || '(без адреса)'} (${n.id})`)
    }
  }
  walk(doc.items, '')
  const vars = doc.vars.filter((v) => v.key).map((v) => `${v.key}${v.secret ? ' (секрет)' : ''}${v.on ? '' : ' (выкл.)'}`)
  return [lines.length ? lines.join('\n') : 'Запросов нет', vars.length ? `Переменные {{…}}: ${vars.join(', ')}` : 'Переменных нет'].join('\n')
}

const kvText = (rows: HttpKV[]) => rows.filter((r) => r.key).map((r) => `  ${r.on ? '' : '(выкл.) '}${r.key}: ${r.value}`)
/** A request in full (as the section shows it). */
export function httpRequestText(r: HttpRequest): string {
  return [
    `${r.method} ${r.url} — «${r.name}» (${r.id})`,
    ...(r.params.some((p) => p.key) ? ['Параметры:', ...kvText(r.params)] : []),
    ...(r.headers.some((p) => p.key) ? ['Заголовки:', ...kvText(r.headers)] : []),
    r.auth.type === 'none' ? '' : `Авторизация: ${r.auth.type}`,
    r.body.mode === 'none' ? '' : r.body.mode === 'json' || r.body.mode === 'raw' ? `Тело (${r.body.mode}):\n${r.body.text}` : ['Тело (' + r.body.mode + '):', ...kvText(r.body.rows)].join('\n'),
    r.pre.requests.length || r.pre.script.trim() ? `Перед запуском: ${r.pre.requests.length} запр.${r.pre.script.trim() ? ' + скрипт' : ''}` : '',
    r.post.trim() ? `Скрипт ответа:\n${r.post}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

/** What an agent gives for a request: only the fields it sets (the rest kept, or a new request's defaults). */
export interface HttpRequestInput {
  id?: string
  /** A folder's id or name path «A/B» (made when missing); none — the top (a new one) / where it is. */
  folder?: string
  name?: string
  method?: string
  url?: string
  params?: Record<string, string>
  headers?: Record<string, string>
  /** JSON / text; a non-string — as JSON. */
  body?: unknown
  bodyMode?: string
  auth?: { type?: string; token?: string; user?: string; pass?: string }
}

const rowsOf = (o: Record<string, string>): HttpKV[] => Object.entries(o).map(([k, v]) => kv(k, String(v)))
const oneOf = <T extends string>(list: readonly T[], v: unknown, what: string): T => {
  const hit = list.find((m) => m.toLowerCase() === String(v).trim().toLowerCase())
  if (!hit) throw new Error(`${what}: ${list.join(' | ')}, а не «${String(v)}»`)
  return hit
}

/** The folder by id, or by a name path (each step found by name, made when missing). */
function folderFor(doc: Pick<HttpDoc, 'items'>, ref: string): HttpNode[] {
  const byId = findNode(doc.items, ref)
  if (byId?.type === 'folder') return byId.children
  let list = doc.items
  for (const name of ref.split('/').map((s) => s.trim()).filter(Boolean)) {
    let f = list.find((n): n is HttpFolder => n.type === 'folder' && n.name === name)
    if (!f) list.push((f = newFolder(name)))
    list = f.children
  }
  return list
}
/** Takes a node out of wherever it is. */
function detach(list: HttpNode[], id: string): boolean {
  const i = list.findIndex((n) => n.id === id)
  if (i >= 0) return !!list.splice(i, 1)
  return list.some((n) => n.type === 'folder' && detach(n.children, id))
}

/** A request made (no id) or changed (its id): the fields given set, the rest kept. The request. */
export function upsertHttpRequest(doc: Pick<HttpDoc, 'items'>, a: HttpRequestInput): HttpRequest {
  const old = a.id ? findNode(doc.items, a.id) : undefined
  if (a.id && old?.type !== 'request') throw new Error(`Нет запроса ${a.id} — http_list`)
  const r = (old as HttpRequest | undefined) ?? newRequest(a.name?.trim() || 'Новый запрос')
  if (a.name?.trim()) r.name = a.name.trim()
  if (a.method !== undefined) r.method = oneOf(HTTP_METHODS, a.method, 'Метод')
  if (a.url !== undefined) r.url = String(a.url).trim()
  if (a.params) r.params = rowsOf(a.params)
  if (a.headers) r.headers = rowsOf(a.headers)
  if (a.body !== undefined) {
    const text = typeof a.body === 'string' ? a.body : JSON.stringify(a.body, null, 2)
    const mode = a.bodyMode ? oneOf(HTTP_BODY_MODES, a.bodyMode, 'Вид тела') : typeof a.body === 'string' && !/^\s*[[{]/.test(a.body) ? 'raw' : 'json'
    r.body = { ...r.body, mode, text }
  }
  if (a.auth) r.auth = { ...r.auth, ...a.auth, type: a.auth.type ? oneOf(HTTP_AUTH_TYPES, a.auth.type, 'Авторизация') : r.auth.type }
  if (!old || a.folder) {
    if (old) detach(doc.items, old.id)
    ;(a.folder ? folderFor(doc, a.folder) : doc.items).push(r)
  }
  return r
}

/** A request by its id, or by its name when that is one request's only. */
export function httpRequestOf(doc: Pick<HttpDoc, 'items'>, ref: string): HttpRequest {
  const n = findNode(doc.items, ref)
  if (n?.type === 'request') return n
  const named = allRequests(doc.items).filter((x) => x.req.name === ref)
  if (named.length === 1) return named[0].req
  throw new Error(named.length ? `Запросов «${ref}» несколько — укажи id (http_list)` : `Нет запроса ${ref} — http_list`)
}

/** A request (id or its one name) or a folder (id, with all in it) taken out of the collection: what it was. */
export function removeHttpNode(doc: Pick<HttpDoc, 'items'>, ref: string): string {
  const n = findNode(doc.items, ref) ?? httpRequestOf(doc, ref)
  const list = parentListOf(doc.items, n.id)!
  list.splice(list.indexOf(n), 1)
  return n.type === 'folder' ? `папка «${n.name}» со всем, что в ней` : `запрос ${n.method} «${n.name}»`
}

/** A run's outcome: the status, the time, the headers, the body (cut), the script's result, the failure. */
export function httpRunText(out: HttpRunResult): string {
  const r = out.response
  const body = r ? (r.body.length > BODY_MAX ? `${r.body.slice(0, BODY_MAX)}\n…(обрезано, всего ${r.body.length} симв.)` : r.body) : ''
  return [
    ...out.chain.map((s) => `перед ним: ${s.method} ${s.name} → ${s.status ?? s.error ?? '?'}`),
    r ? `${r.status} ${r.statusText} · ${r.time} мс · ${r.size} Б · ${r.url}` : '',
    r ? `Заголовки: ${r.headers.slice(0, 20).map(([k, v]) => `${k}: ${v}`).join('; ')}` : '',
    body ? `Тело:\n${body}` : '',
    out.hasResult ? `Результат скрипта: ${JSON.stringify(out.result).slice(0, BODY_MAX)}` : '',
    out.error ? `Ошибка: ${out.error}` : '',
    out.logs.length ? `Лог: ${out.logs.slice(-10).join(' | ')}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}
