import { BODY_MODES, findNode, type HttpDoc, type HttpMethod, type HttpRequest } from './http'
import { docVarMap, envOf } from './httpEnv'
import { folderScripts, foldersOf } from './httpInherit'
import { autoMessages, isSocketRequest, SOCKET_METHOD } from './httpSocket'

/**
 * A protected environment (a live stand): a request that may change its data goes only after the person's yes — said
 * in the HTTP section. The check is in the sending itself: no script, chain, note or agent gets round it.
 */

/** Methods that change nothing on the server. */
export const SAFE_HTTP_METHODS: ReadonlySet<HttpMethod> = new Set(['GET', 'HEAD', 'OPTIONS', 'QUERY'])
type Vars = Record<string, string>
/** A request may change the server's data: by its method, or by its body where that says it (a GraphQL query is sent by POST too); a WebSocket — by what it sends. */
export const changesData = (r: HttpRequest, vars: Vars): boolean => (isSocketRequest(r, vars) ? autoMessages(r).length > 0 : methodChanges(r, vars))
const methodChanges = (r: HttpRequest, vars: Vars): boolean => !SAFE_HTTP_METHODS.has(r.method) && (r.method !== 'POST' || (BODY_MODES[r.body.mode].changes?.(r.body, vars) ?? true))

/** The requests a run sends by itself: those before each one, and it. */
function sentBy(doc: Pick<HttpDoc, 'items'>, reqs: readonly HttpRequest[]): HttpRequest[] {
  const before = (r: HttpRequest) => r.pre.requests.map((id) => findNode(doc.items, id)).filter((n): n is HttpRequest => n?.type === 'request')
  return [...new Map(reqs.flatMap((r) => [...before(r), r]).map((r) => [r.id, r])).values()]
}
/** A script that sends requests itself (which ones — known only as it runs). */
const SENDS = /\b(qa\s*\.\s*(run|send)|sendRequest)\s*\(/
/** May it change the server's data: a changing method on the way, or a script that sends something of its own. */
export function mayChange(doc: Pick<HttpDoc, 'items' | 'vars' | 'envs' | 'env'>, reqs: readonly HttpRequest[]): boolean {
  const scripts = (r: HttpRequest) => {
    const folders = foldersOf(doc.items, r.id)
    return [r.pre.script, r.post, ...[...folderScripts(folders, 'pre'), ...folderScripts(folders, 'post')].map((s) => s.code)]
  }
  const vars = docVarMap(doc)
  return sentBy(doc, reqs).some((r) => changesData(r, vars) || scripts(r).some((s) => SENDS.test(s)))
}
/** The question a run asks first (undefined — nothing to ask: the environment is not protected, or nothing changes). */
export function guardQuestion(doc: Pick<HttpDoc, 'items' | 'vars' | 'envs' | 'env'>, reqs: readonly HttpRequest[]): string | undefined {
  const env = envOf(doc)
  if (!env?.protected) return undefined
  const vars = docVarMap(doc)
  const changing = sentBy(doc, reqs).filter((r) => changesData(r, vars))
  if (!changing.length) return undefined
  const names = changing.slice(0, 5).map((r) => named(r, vars))
  return `Окружение «${env.name}» защищено. Изменяющие запросы: ${names.join(', ')}${changing.length > 5 ? ` и ещё ${changing.length - 5}` : ''}`
}
/** The same for one request about to go (a script's own; one whose scripts have changed what it sends). */
export function guardedRequest(doc: Pick<HttpDoc, 'vars' | 'envs' | 'env'>, r: HttpRequest, vars: Vars): string | undefined {
  const env = envOf(doc)
  return env?.protected && changesData(r, vars) ? `Окружение «${env.name}» защищено. Отправляется изменяющий запрос: ${named(r, vars)}` : undefined
}
const named = (r: HttpRequest, vars: Vars) => `${isSocketRequest(r, vars) ? SOCKET_METHOD : r.method} «${r.name}»`
/** The question before a message is sent into an open WebSocket (undefined — nothing to ask). */
export function guardedMessage(doc: Pick<HttpDoc, 'vars' | 'envs' | 'env'>): string | undefined {
  const env = envOf(doc)
  return env?.protected ? `Окружение «${env.name}» защищено. Сообщение уйдёт в открытое соединение WebSocket` : undefined
}
/** Said to those who cannot answer (a note, an agent). */
export const ONLY_BY_HAND = 'Подтвердить может только человек: откройте раздел HTTP и отправьте запрос там'
