import type { ApiOp } from '../openapi'
import { httpBlocks } from '../httpBlock'
import type { ApiEndpoint, FieldStat, Shape } from './model'

// ---------- in words ----------
export const avgMs = (e: ApiEndpoint) => (e.count ? Math.round(e.msSum / e.count) : 0)
export const errCount = (e: ApiEndpoint) => Object.entries(e.statuses).reduce((n, [s, c]) => (s === '0' || Number(s) >= 400 ? n + c : n), 0)
export const statusLine = (e: ApiEndpoint) =>
  Object.entries(e.statuses)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([s, c]) => `${s === '0' ? 'сбой' : s}×${c}`)
    .join(' ')
/** A field in words: its types (and look), how often there, null seen. */
export function fieldLine(f: FieldStat, bodies: number): { type: string; often: string } {
  const types = f.types.filter((t) => t !== 'null')
  const type = types.length ? `${types.join(' | ')}${f.fmt ? ` (${f.fmt})` : ''}${f.nulls ? ', бывает null' : ''}` : 'всегда null'
  const often = f.n >= bodies ? 'всегда' : `${Math.round((f.n / Math.max(1, bodies)) * 100)}%`
  return { type, often }
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ')
function fieldsMd(title: string, sh: Shape): string[] {
  const rows = Object.entries(sh.fields)
  if (!rows.length) return []
  return [
    `**${title}** (тел: ${sh.bodies})`,
    '',
    '| Поле | Тип | Есть | Пример |',
    '| --- | --- | --- | --- |',
    ...rows.map(([p, f]) => {
      const l = fieldLine(f, sh.bodies)
      return `| \`${cell(p)}\` | ${cell(l.type)} | ${l.often} | ${f.ex !== undefined ? cell(f.ex) : ''} |`
    }),
    '',
  ]
}
/** The map of a site as a note: the endpoints' table, each one's fields and a request to run again; the spec's gaps. */
export function apiMapMd(host: string, list: ApiEndpoint[], spec?: { title: string; byKey: Record<string, ApiOp>; notCalled: ApiOp[] }, authOf: (url: string) => Array<[string, string]> = () => []): string {
  const at = new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const sorted = [...list].sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method))
  const out = [
    `# Карта API ${host}`,
    '',
    `> [!info] Собрано из трафика страниц (${at}): методов ${list.length}, вызовов ${list.reduce((n, e) => n + e.count, 0)}${spec ? ` · Swagger «${spec.title}»: нет в нём ${list.filter((e) => !spec.byKey[e.key]).length}, не вызывались ${spec.notCalled.length}` : ''}`,
    '',
    '| Метод | Путь | Вызовов | Ответы | Среднее | Страницы' + (spec ? ' | Swagger |' : ' |'),
    '| --- | --- | --- | --- | --- | ---' + (spec ? ' | --- |' : ' |'),
    ...sorted.map(
      (e) =>
        `| ${e.method} | \`${cell(e.path)}\`${e.op ? ` · ${cell(e.op)}` : ''} | ${e.count} | ${statusLine(e)} | ${avgMs(e)} мс | ${cell(Object.keys(e.pages).slice(0, 3).join(', '))}${Object.keys(e.pages).length > 3 ? ' …' : ''}` +
        (spec ? ` | ${spec.byKey[e.key] ? cell(spec.byKey[e.key].summary || '✓') : '**нет**'} |` : ' |'),
    ),
    '',
  ]
  if (spec?.notCalled.length) out.push('## Есть в Swagger, но не вызывались', '', ...spec.notCalled.map((o) => `- ${o.method.toUpperCase()} \`${o.path}\`${o.summary ? ` — ${o.summary}` : ''}`), '')
  const taken = new Set<string>()
  for (const e of sorted) {
    out.push(`## ${e.method} ${e.path}${e.op ? ` · ${e.op}` : ''}`, '')
    out.push(`Вызовов ${e.count} · ответы ${statusLine(e)} · среднее ${avgMs(e)} мс, макс. ${e.msMax} мс${e.query.length ? ` · параметры: ${e.query.map((q) => `\`${q}\``).join(', ')}` : ''}`, '')
    if (Object.keys(e.pages).length) out.push(`Страницы: ${Object.keys(e.pages).map((p) => `\`${cell(p)}\``).join(', ')}`, '')
    out.push(...fieldsMd('Отправляется', e.req), ...fieldsMd('Приходит', e.res))
    const s = e.sample ?? e.errSample
    if (s) out.push(httpBlocks([{ method: e.method, url: s.url, body: s.reqBody, contentType: s.contentType }], authOf, taken), '')
  }
  return out.join('\n')
}
