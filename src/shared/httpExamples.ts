import type { HttpResponse } from './http'
import { stampedId } from './id'
import { compareTexts, type DiffResult } from './textDiff'

/** A request's saved examples — answers kept by the person (or an agent) with a name — and two answers compared. */
export interface HttpExample {
  id: string
  name: string
  /** When, ms. */
  at: number
  status: number
  statusText: string
  headers: Array<[string, string]>
  /** The text (kept encrypted on disk, as the headers). */
  body: string
}
export const EXAMPLE_LIMITS = { perRequest: 20, bodyChars: 200_000 } as const
/** The headers that let one in: never kept in an example. */
const LOGIN_HEADERS: ReadonlySet<string> = new Set(['set-cookie', 'authorization', 'proxy-authorization'])

/** An answer made an example (one that is no text, or too big — refused). */
export function exampleOf(r: HttpResponse, name: string): HttpExample {
  if (r.binary) throw new Error('Ответ — не текст: такой примером не сохраняется, его можно сохранить в файл')
  if (r.body.length > EXAMPLE_LIMITS.bodyChars) throw new Error(`Ответ слишком велик для примера: больше ${EXAMPLE_LIMITS.bodyChars / 1000} тысяч знаков`)
  return { id: stampedId(), name: name.trim() || `${r.status} ${r.statusText}`.trim(), at: Date.now(), status: r.status, statusText: r.statusText, headers: r.headers.filter(([k]) => !LOGIN_HEADERS.has(k.toLowerCase())), body: r.body }
}
/** An example put into a request's list (the list is made when there is none). */
export function addExample(req: { examples?: HttpExample[] }, e: HttpExample): void {
  const list = (req.examples ??= [])
  if (list.length >= EXAMPLE_LIMITS.perRequest) throw new Error(`У запроса уже ${EXAMPLE_LIMITS.perRequest} примеров — удалите лишние`)
  list.push(e)
}

/** What of an answer is compared. */
export type Comparable = Pick<HttpResponse, 'status' | 'body'>
/** Two answers compared: the bodies (JSON — by its structure, the keys sorted), and the status. */
export interface AnswersDiff extends DiffResult {
  status?: { left: number; right: number }
}
export function compareAnswers(left: Comparable, right: Comparable): AnswersDiff {
  return { ...compareTexts(left.body, right.body), ...(left.status !== right.status ? { status: { left: left.status, right: right.status } } : {}) }
}
/** The difference as text: only the changed lines, «-» was, «+» is now. */
export function diffText(d: AnswersDiff, max = 200): string {
  const line = (mark: string, segs: ReadonlyArray<{ t: string }>) => `${mark} ${segs.map((s) => s.t).join('')}`
  const lines = d.rows.filter((r) => r.kind !== 'same').flatMap((r) => [...(r.l ? [line('-', r.l.segs)] : []), ...(r.r ? [line('+', r.r.segs)] : [])])
  return [
    d.status ? `Статус: ${d.status.left} → ${d.status.right}` : '',
    lines.length ? `Тело: добавлено ${d.stats.added}, убрано ${d.stats.removed}, изменено ${d.stats.changed}` : 'Тело одинаковое',
    ...lines.slice(0, max),
    lines.length > max ? `…ещё строк: ${lines.length - max}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}
