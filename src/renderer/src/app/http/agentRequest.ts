import { findNode, newFolder, newRequest, type HttpDoc, type HttpFolder, type HttpNode, type HttpRequest, type HttpRunResult } from '../../../../shared/http'
import { isInside, parentListOf } from '../../../../shared/httpCollection'
import { docVarMap } from '../../../../shared/httpEnv'
import { FEED_LABEL, feedEndText, type HttpFeed } from '../../../../shared/httpFeed'
import { isSocketRequest, SOCKET_METHOD } from '../../../../shared/httpSocket'
import { folderAt, httpRequestOf, pathOf } from './agentArgs'
import type { AgentArgs } from './httpFeature'
import { AGENT_FEATURES } from './httpFeatures'

/**
 * The HTTP collection in an agent's hands: an outline (titles first — a request in full on demand), a request or a
 * folder made or changed by a few fields (each field — its feature's: `features/<id>/spec.ts`), a run's outcome as text.
 */
type Items = Pick<HttpDoc, 'items'>
const BODY_MAX = 4000
const MESSAGE_MAX = 1000

/** The collection: a line per folder and request (its id, method, name, address), the variables' names. */
export function httpOutline(doc: Pick<HttpDoc, 'items' | 'vars' | 'envs' | 'env'>): string {
  const lines: string[] = []
  const values = docVarMap(doc)
  const walk = (list: HttpNode[], pad: string) => {
    for (const n of list) {
      if (n.type === 'folder') {
        lines.push(`${pad}📁 ${n.name} (${n.id})`)
        walk(n.children, `${pad}  `)
      } else lines.push(`${pad}- ${isSocketRequest(n, values) ? SOCKET_METHOD : n.method} ${n.name} — ${n.url || '(без адреса)'} (${n.id})`)
    }
  }
  walk(doc.items, '')
  const vars = doc.vars.filter((v) => v.key).map((v) => `${v.key}${v.secret ? ' (секрет)' : ''}${v.on ? '' : ' (выкл.)'}`)
  const envs = (doc.envs ?? []).map((e) => `${e.id === doc.env ? '→ ' : ''}${e.name}${e.protected ? ' [защищено]' : ''} (${e.vars.filter((v) => v.key && v.on).map((v) => v.key).join(', ') || 'пусто'})`)
  return [lines.length ? lines.join('\n') : 'Запросов нет', vars.length ? `Переменные {{…}}: ${vars.join(', ')}` : 'Переменных нет', ...(envs.length ? [`Окружения (→ выбранное, его значения важнее общих): ${envs.join('; ')}`] : [])].join('\n')
}

/** The messages of a stream: the latest that fit, in the order they came. */
function feedText(f: HttpFeed): string {
  const lines: string[] = []
  let room = BODY_MAX
  for (const m of [...f.messages].reverse()) {
    const line = `  ${m.dir === 'out' ? '↑' : '↓'} ${m.event ? `[${m.event}] ` : ''}${m.binary ? `(двоичное, ${m.size} Б) ` : ''}${m.text.length > MESSAGE_MAX ? `${m.text.slice(0, MESSAGE_MAX)}… (${m.text.length} симв.)` : m.text}`
    if ((room -= line.length) < 0) break
    lines.unshift(line)
  }
  const all = f.dropped + f.messages.length
  return [`Сообщения ${FEED_LABEL[f.kind]}: ${all}${lines.length < all ? `, показаны последние ${lines.length}` : ''}; ${feedEndText(f)}`, ...lines].join('\n')
}
const said = (parts: string[]) => parts.filter(Boolean).join('\n')
/** A request in full (as the section shows it). */
export const httpRequestText = (r: HttpRequest, doc: Items = { items: [] }): string => said([`${r.method} ${r.url} — «${r.name}» (${r.id})`, ...AGENT_FEATURES.map((f) => f.ai.request?.tell(r, doc) ?? '')])
/** A folder: what its requests take from it, how it is run. */
export const httpFolderText = (f: HttpFolder, doc: Items = { items: [] }): string =>
  said([`📁 «${f.name}» (${f.id}): запросов и папок — ${f.children.length}`, ...AGENT_FEATURES.map((x) => x.ai.folder?.tell(f, doc) ?? '')])

/** The folder by id, or by a name path (each step found by name, made when missing); its list. */
function folderFor(doc: Items, ref: string): HttpNode[] {
  const there = folderAt(doc, ref)
  if (there) return there.children
  let list = doc.items
  for (const name of pathOf(ref)) {
    let f = list.find((n): n is HttpFolder => n.type === 'folder' && n.name === name)
    // (taken back from the list: where the collection is reactive, it is what is watched)
    if (!f) f = list[list.push(newFolder(name)) - 1] as HttpFolder
    list = f.children
  }
  return list
}
/** Put where the agent asked: a new one — there or on top, one that was — moved only when asked. */
export function placed(doc: Items, node: HttpNode, isNew: boolean, folder: unknown): void {
  const ref = typeof folder === 'string' ? folder.trim() : ''
  if (!isNew && !ref) return
  const into = ref ? folderAt(doc, ref) : undefined
  if (into && (into.id === node.id || isInside(into.id, node))) throw new Error('Папку нельзя положить в саму себя')
  const to = ref ? folderFor(doc, ref) : doc.items
  const from = parentListOf(doc.items, node.id)
  if (from === to) return
  from?.splice(from.indexOf(node), 1)
  to.push(node)
}
const nameOf = (a: AgentArgs) => (typeof a.name === 'string' ? a.name.trim() : '')

/** A request made (no id) or changed (its id): the fields given set, the rest kept. The request. */
export function upsertHttpRequest(doc: Items, a: AgentArgs): HttpRequest {
  const old = a.id ? findNode(doc.items, String(a.id)) : undefined
  if (a.id && old?.type !== 'request') throw new Error(`Нет запроса ${String(a.id)} — http_list`)
  const r = (old as HttpRequest | undefined) ?? newRequest(nameOf(a) || 'Новый запрос')
  if (nameOf(a)) r.name = nameOf(a)
  for (const f of AGENT_FEATURES) f.ai.request?.apply(r, a, doc)
  placed(doc, r, !old, a.folder)
  return findNode(doc.items, r.id) as HttpRequest
}
/** A folder made (no id) or changed: its name, its place, what its requests take from it, how it is run. */
export function upsertHttpFolder(doc: Items, a: AgentArgs): HttpFolder {
  const old = a.id ? findNode(doc.items, String(a.id)) : undefined
  if (a.id && old?.type !== 'folder') throw new Error(`Нет папки ${String(a.id)} — http_list`)
  if (!old && !nameOf(a)) throw new Error('У новой папки должно быть имя (name)')
  const f = (old as HttpFolder | undefined) ?? newFolder(nameOf(a))
  if (nameOf(a)) f.name = nameOf(a)
  for (const x of AGENT_FEATURES) x.ai.folder?.apply(f, a, doc)
  placed(doc, f, !old, a.folder)
  return findNode(doc.items, f.id) as HttpFolder
}

/** A request (id or its one name) or a folder (id, with all in it) taken out of the collection: what it was. */
export function removeHttpNode(doc: Items, ref: string): string {
  const n = findNode(doc.items, ref) ?? httpRequestOf(doc, ref)
  const list = parentListOf(doc.items, n.id)!
  list.splice(list.indexOf(n), 1)
  return n.type === 'folder' ? `папка «${n.name}» со всем, что в ней` : `запрос ${n.method} «${n.name}»`
}

/** A run's outcome: the status, the time, the headers, the body (cut), the script's result, the failure. */
export function httpRunText(out: HttpRunResult): string {
  const r = out.response
  const body = r?.binary ? '(двоичные данные — файл сохраняет пользователь в разделе HTTP)' : r ? (r.body.length > BODY_MAX ? `${r.body.slice(0, BODY_MAX)}\n…(обрезано, всего ${r.body.length} симв.)` : r.body) : ''
  return said([
    ...out.chain.map((s) => `перед ним: ${s.method} ${s.name} → ${s.status ?? s.error ?? '?'}`),
    r ? `${r.status} ${r.statusText} · ${r.time} мс · ${r.size} Б · ${r.url}` : '',
    r ? `Заголовки: ${r.headers.slice(0, 20).map(([k, v]) => `${k}: ${v}`).join('; ')}` : '',
    r?.feed ? feedText(r.feed) : body ? `Тело:\n${body}` : '',
    out.session ? `Отправлено с сеансом встроенного браузера: ${out.session.host}${out.session.who ? `, ${out.session.who}` : ''}` : '',
    out.answerErrors?.length ? ['Ошибки в ответе:', ...out.answerErrors.map((e) => `  ${e}`)].join('\n') : '',
    out.hasResult ? `Результат скрипта: ${JSON.stringify(out.result).slice(0, BODY_MAX)}` : '',
    out.checks?.length ? ['Проверки:', ...out.checks.map((c) => `  ${c.ok ? '✓' : '✗'} ${c.label}${c.ok ? '' : ` — ${c.got}`}`)].join('\n') : '',
    out.error ? `Ошибка: ${out.error}` : '',
    out.logs.length ? `Лог: ${out.logs.slice(-10).join(' | ')}` : '',
  ])
}
