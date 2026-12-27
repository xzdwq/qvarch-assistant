import { allRequests, findNode, kv, type HttpDoc, type HttpFolder, type HttpKV, type HttpRequest } from '../../../../shared/http'

/** What an agent gives, read: a value out of place is told in words (the agent mends it itself). */

export const KV_SCHEMA = { type: 'object', additionalProperties: { type: 'string' } } as const
export const REQUEST_REF = { type: 'string', description: 'id или имя запроса' } as const
export const FOLDER_REF = { type: 'string', description: 'id папки или путь «A/B»' } as const

export const rowsOf = (o: unknown): HttpKV[] => Object.entries((o ?? {}) as Record<string, unknown>).map(([k, v]) => kv(k, String(v ?? '')))
export const kvText = (rows: readonly HttpKV[]): string[] => rows.filter((r) => r.key).map((r) => `  ${r.on ? '' : '(выкл.) '}${r.key}: ${r.value}${r.file ? ' (файл)' : ''}`)
/** One of a set, any case. */
export function oneOf<T extends string>(list: readonly T[], v: unknown, what: string): T {
  const hit = list.find((m) => m.toLowerCase() === String(v).trim().toLowerCase())
  if (!hit) throw new Error(`${what}: ${list.join(' | ')}, а не «${String(v)}»`)
  return hit
}
export const textOf = (v: unknown, what: string): string => {
  const s = typeof v === 'string' ? v.trim() : ''
  if (!s) throw new Error(`Не задано: ${what}`)
  return s
}

type Items = Pick<HttpDoc, 'items'>
/** A request by its id, or by its name when that is one request's only. */
export function httpRequestOf(doc: Items, ref: string): HttpRequest {
  const n = findNode(doc.items, ref)
  if (n?.type === 'request') return n
  const named = allRequests(doc.items).filter((x) => x.req.name === ref || [...x.path, x.req.name].join('/') === ref)
  if (named.length === 1) return named[0].req
  throw new Error(named.length ? `Запросов «${ref}» несколько — укажи id (http_list)` : `Нет запроса ${ref} — http_list`)
}
/** A folder by its id or its path of names (undefined — none). */
export function folderAt(doc: Items, ref: string): HttpFolder | undefined {
  const byId = findNode(doc.items, ref)
  if (byId?.type === 'folder') return byId
  let list = doc.items
  let at: HttpFolder | undefined
  for (const name of pathOf(ref)) {
    at = list.find((n): n is HttpFolder => n.type === 'folder' && n.name === name)
    if (!at) return undefined
    list = at.children
  }
  return at
}
export function httpFolderOf(doc: Items, ref: string): HttpFolder {
  const f = folderAt(doc, ref)
  if (!f) throw new Error(`Нет папки ${ref} — http_list`)
  return f
}
export const pathOf = (ref: string): string[] =>
  ref
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean)
