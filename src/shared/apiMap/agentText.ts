import type { ApiEndpoint, Shape } from './model'
import type { ApiMapHost } from '../browser/api'

/**
 * The browser's API map as an agent reads it: the sites, a site's endpoints a line each (titles first), one endpoint
 * in full — its request and answer fields — on demand.
 */

const LIST_MAX = 120
const FIELDS_MAX = 60

export const apiHostsText = (hosts: readonly ApiMapHost[]): string =>
  hosts.length ? hosts.map((h) => `- ${h.host}: адресов ${h.endpoints}, вызовов ${h.calls}`).join('\n') : 'Карта API пуста: она копится, пока открыты страницы в браузере'

const statusText = (s: Record<string, number>) =>
  Object.entries(s)
    .map(([k, n]) => `${k === '0' ? 'сбой' : k}×${n}`)
    .join(' ')
const endpointLine = (e: ApiEndpoint) => `- ${e.method} ${e.path}${e.op ? ` · ${e.op}` : ''} — ×${e.count} · ${statusText(e.statuses)} · ~${Math.round(e.msSum / Math.max(1, e.count))} мс`

/** A site's endpoints, the most called first. */
export function apiEndpointsText(host: string, list: readonly ApiEndpoint[]): string {
  const sorted = [...list].sort((a, b) => b.count - a.count)
  const shown = sorted.slice(0, LIST_MAX).map(endpointLine)
  return [`${host}: адресов ${list.length}`, ...shown, sorted.length > LIST_MAX ? `…ещё ${sorted.length - LIST_MAX}` : ''].filter(Boolean).join('\n')
}

const shapeText = (s: Shape) =>
  Object.entries(s.fields)
    .slice(0, FIELDS_MAX)
    .map(([path, f]) => `  ${path}: ${f.types.join('|')}${f.n < s.bodies ? ` (в ${f.n} из ${s.bodies})` : ''}${f.ex ? ` = ${f.ex}` : ''}`)

/** One endpoint in full: where it is called from, its query keys, its request and answer fields. */
export function apiEndpointText(e: ApiEndpoint): string {
  return [
    endpointLine(e).slice(2),
    e.query.length ? `Параметры запроса: ${e.query.join(', ')}` : '',
    Object.keys(e.pages).length ? `Со страниц: ${Object.keys(e.pages).slice(0, 10).join(', ')}` : '',
    e.req.bodies ? ['Тело запроса:', ...shapeText(e.req)].join('\n') : '',
    e.res.bodies ? ['Ответ:', ...shapeText(e.res)].join('\n') : '',
  ]
    .filter(Boolean)
    .join('\n')
}
