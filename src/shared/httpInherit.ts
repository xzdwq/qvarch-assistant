import { findNode, type HttpFolder, type HttpNode, type HttpRequest } from './http'
import { newAuth, type HttpAuth } from './httpAuth'
import { resolvedOptions } from './httpOptions'

/** What a request takes from the folders it lies in: the authorization, the headers, the scripts, how it is sent. */

/** The folders a node lies in, the outermost first (a request of no collection — a note's — in none). */
export function foldersOf(items: HttpNode[], id: string): HttpFolder[] {
  for (const n of items) {
    if (n.type !== 'folder') continue
    if (n.children.some((c) => c.id === id)) return [n]
    const deeper = foldersOf(n.children, id)
    if (deeper.length) return [n, ...deeper]
  }
  return []
}

/** The authorization a node takes: its own, else the nearest folder's that sets one (`from`), else none. */
export function resolvedAuth(own: HttpAuth | undefined, folders: HttpFolder[]): { auth: HttpAuth; from?: HttpFolder } {
  if (own && own.type !== 'inherit') return { auth: own }
  const from = folders.findLast((f) => f.auth && f.auth.type !== 'inherit')
  return from ? { auth: from.auth!, from } : { auth: newAuth('none') }
}

/** The folders' headers a node gets: the nearer folder's wins, one the node sets itself is not here. */
export function inheritedHeaders(own: HttpRequest['headers'], folders: HttpFolder[]): Array<{ key: string; value: string; from: HttpFolder }> {
  const taken = new Set(own.filter((h) => h.on && h.key).map((h) => h.key.trim().toLowerCase()))
  const out: Array<{ key: string; value: string; from: HttpFolder }> = []
  for (const from of [...folders].reverse()) {
    const mine = (from.headers ?? []).filter((h) => h.on && h.key && !taken.has(h.key.trim().toLowerCase()))
    // (a name twice in one folder goes twice, as in a request)
    for (const h of mine) taken.add(h.key.trim().toLowerCase())
    out.push(...mine.map((h) => ({ key: h.key, value: h.value, from })))
  }
  return out
}

/** The request as it is sent: with all its folders give it. */
export function effectiveRequest(req: HttpRequest, folders: HttpFolder[]): HttpRequest {
  const extra = inheritedHeaders(req.headers, folders).map(({ key, value }) => ({ on: true, key, value }))
  return { ...req, auth: resolvedAuth(req.auth, folders).auth, headers: [...req.headers, ...extra], options: resolvedOptions([...folders, req]) }
}
/** The same for a request of the collection, by where it lies there. */
export const effectiveIn = (items: HttpNode[], req: HttpRequest): HttpRequest => effectiveRequest(req, findNode(items, req.id) ? foldersOf(items, req.id) : [])

/** The folders' scripts of a stage, in the order they run (before the request's own). */
export const folderScripts = (folders: HttpFolder[], stage: 'pre' | 'post'): Array<{ code: string; label: string }> =>
  folders.filter((f) => f[stage]?.trim()).map((f) => ({ code: f[stage]!, label: f.name }))
