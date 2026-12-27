import { getIntrospectionQuery, type GraphQLSchema } from 'graphql'
import { shallowReactive } from 'vue'
import { buildUrl, type HttpDoc, type HttpRequest } from '@shared/http'
import { newAuth } from '@shared/httpAuth'
import { docVarMap } from '@shared/httpEnv'
import { effectiveIn } from '@shared/httpInherit'
import { shortId } from '@shared/id'
import { schemaFrom } from '@shared/graphql/schema'

/**
 * The servers' GraphQL schemas, by the address: asked for by hand (or by an agent), held while the app lives, kept
 * packed on the disk (IndexedDB) — a big server's is tens of megabytes.
 */
const held = shallowReactive(new Map<string, GraphQLSchema>())
const KEPT_MAX = 20

/** A request's address as the schemas are kept by ('' — none yet): no login of it, no query. */
export function schemaKey(req: HttpRequest, doc: HttpDoc): string {
  const url = buildUrl({ ...req, params: [], auth: newAuth('none') }, docVarMap(doc))
  return /^https?:\/\//i.test(url) ? url.replace(/[?#].*$/, '') : ''
}
export const heldSchema = (key: string): GraphQLSchema | undefined => held.get(key)

// ---------- the disk ----------

interface Kept {
  at: number
  packed: Blob
}
const STORE = 'schemas'
const done = <T,>(r: IDBRequest<T>): Promise<T> => new Promise((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error ?? new Error('IndexedDB')))))
let opening: Promise<IDBDatabase> | undefined
function base(): Promise<IDBDatabase> {
  if (!opening) {
    const r = indexedDB.open('qa-graphql', 1)
    r.onupgradeneeded = () => void r.result.createObjectStore(STORE)
    opening = done(r)
  }
  return opening
}
const store = async (mode: IDBTransactionMode) => (await base()).transaction(STORE, mode).objectStore(STORE)
const through = (data: Blob, way: GenericTransformStream) => new Response(data.stream().pipeThrough(way as ReadableWritablePair<Uint8Array, Uint8Array>))
async function keep(key: string, text: string): Promise<void> {
  const packed = await through(new Blob([text]), new CompressionStream('gzip')).blob()
  const s = await store('readwrite')
  await done(s.put({ at: Date.now(), packed } satisfies Kept, key))
  const [keys, all] = await Promise.all([done(s.getAllKeys()), done(s.getAll() as IDBRequest<Kept[]>)])
  const old = keys.map((k, i) => ({ k, at: all[i].at })).sort((a, b) => b.at - a.at).slice(KEPT_MAX)
  for (const { k } of old) s.delete(k)
}
/** The schema kept from before taken up (undefined — there is none). */
export async function recall(key: string): Promise<GraphQLSchema | undefined> {
  if (!key || held.has(key)) return held.get(key)
  try {
    const kept = (await done((await store('readonly')).get(key))) as Kept | undefined
    if (!kept) return undefined
    const schema = schemaFrom(await through(kept.packed, new DecompressionStream('gzip')).text())
    // (a fresh one may have come meanwhile)
    if (!held.has(key)) held.set(key, schema)
    return held.get(key)
  } catch {
    return undefined
  }
}
/** A schema's text taken as the address's own (from the server, from a file). */
export async function takeSchema(key: string, text: string): Promise<GraphQLSchema> {
  const schema = schemaFrom(text)
  held.set(key, schema)
  await keep(key, text).catch(() => undefined)
  return schema
}
export async function forgetSchema(key: string): Promise<void> {
  held.delete(key)
  await done((await store('readwrite')).delete(key))
}

// ---------- the server ----------

/** The schema asked of the server, as the request itself goes: its authorization, its headers, its certificates. */
export async function loadSchema(req: HttpRequest, doc: HttpDoc): Promise<GraphQLSchema> {
  const key = schemaKey(req, doc)
  if (!key) throw new Error('Сначала задайте адрес запроса')
  const own = JSON.parse(JSON.stringify({ doc, req: effectiveIn(doc.items, req) })) as { doc: HttpDoc; req: HttpRequest }
  // (an id of its own: neither in the history, nor in the place of the request's answer)
  const ask: HttpRequest = { ...own.req, id: `schema-${shortId(8)}`, method: 'POST', pre: { requests: [], script: '' }, post: '', checks: [], body: { ...own.req.body, mode: 'graphql', text: getIntrospectionQuery({ descriptions: true }), variables: '', operation: undefined } }
  const out = await window.qa.httpRun(ask, own.doc, undefined, { ask: true })
  const a = out.response
  if (!a) throw new Error(out.error ?? 'Нет ответа')
  if (a.status >= 400) throw new Error(`Сервер не отдал схему: ${out.answerErrors?.[0] ?? `ответ ${a.status}`}`)
  const text = a.raw && a.size > a.body.length ? new TextDecoder().decode(await window.qa.httpBytes(ask.id, a.raw)) : a.body
  try {
    return await takeSchema(key, text)
  } catch (e) {
    throw new Error(`Сервер не отдал схему: ${out.answerErrors?.[0] ?? (e instanceof Error ? e.message : String(e))}`)
  }
}
/** The request's schema: held, kept, else asked of the server. */
export async function schemaOf(req: HttpRequest, doc: HttpDoc, refresh = false): Promise<GraphQLSchema> {
  return (!refresh && (await recall(schemaKey(req, doc)))) || loadSchema(req, doc)
}
