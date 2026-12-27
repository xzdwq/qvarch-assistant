import type { HttpRequest, HttpResponse } from '@shared/http'
import { results } from '../../../../lib/httpRuns'

/** An answer to compare, by what it is called: the last one, a kept run's id, an example's name or id. */
export const LAST = 'last'
type Answer = Pick<HttpResponse, 'status' | 'body' | 'binary'>

export async function answerOf(req: HttpRequest, which: string): Promise<Answer> {
  const example = req.examples?.find((e) => e.id === which) ?? req.examples?.find((e) => e.name === which)
  const got = example ?? (which === LAST ? await lastAnswer(req) : (await window.qa.httpHistoryOpen(req.id, which))?.response)
  if (!got) throw new Error(which === LAST ? 'У запроса ещё нет ответа — сначала отправьте его' : `Нет ответа «${which}»: это ${LAST}, запуск из истории или имя примера`)
  if ('binary' in got && got.binary) throw new Error('Ответ — не текст: сравнить нечего')
  return got
}
/** The answer shown now, else the latest kept one. */
export async function lastAnswer(req: Pick<HttpRequest, 'id'>): Promise<HttpResponse | undefined> {
  const live = results.get(req.id)?.response
  if (live) return live
  const kept = (await window.qa.httpHistory(req.id)).find((x) => x.status !== undefined)
  return kept && (await window.qa.httpHistoryOpen(req.id, kept.id))?.response
}
/** The answer before the last one (the last one, when it is kept, is the newest of the kept). */
export async function previousAnswer(req: Pick<HttpRequest, 'id'>): Promise<string | undefined> {
  return (await window.qa.httpHistory(req.id)).filter((x) => x.status !== undefined)[1]?.id
}
