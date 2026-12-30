import { checkLabel, HTTP_CHECK_OPS, HTTP_CHECK_WHAT, HTTP_CHECK_WHATS, newCheck, type HttpCheck } from '../../../../../../shared/httpChecks'
import { oneOf } from '../../agentArgs'
import type { HttpFeature } from '../../httpFeature'

/** Checks as an agent gives them, whole and right: a comparison the thing does not have is told. */
const checksOf = (list: unknown): HttpCheck[] =>
  (Array.isArray(list) ? (list as Array<Partial<HttpCheck>>) : []).map((c) => {
    const what = oneOf(HTTP_CHECK_WHATS, c.what, 'Что проверять')
    const base = newCheck(what)
    const op = c.op === undefined ? base.op : oneOf(HTTP_CHECK_OPS.filter((o) => HTTP_CHECK_WHAT[what].ops.includes(o)), c.op, `Сравнение для ${what}`)
    return { ...base, op, on: c.on !== false, path: String(c.path ?? ''), value: c.value === undefined ? base.value : String(c.value) }
  })
const text = { type: 'string' }

/** The answer checked without code. */
export const spec: HttpFeature = {
  order: 60,
  label: 'Проверки',
  words: ['проверки ответа', 'checks', 'asserts', 'статус ответа'],
  about: 'проверки ответа без кода: статус, время, заголовок, поле JSON, текст',
  requestTabs: [{ id: 'checks', order: 70, label: 'Проверки', count: (r) => r.checks?.filter((c) => c.on).length ?? 0 }],
  ai: {
    guide: `checks — список, заменяет прежний: {what, path?, op, value?}. Значение и путь могут содержать {{переменные}}.
${HTTP_CHECK_WHATS.map((w) => `- ${w} (${HTTP_CHECK_WHAT[w].label}): op ${HTTP_CHECK_WHAT[w].ops.join(' | ')}${HTTP_CHECK_WHAT[w].path ? `; path — ${HTTP_CHECK_WHAT[w].path}` : ''}; value — ${HTTP_CHECK_WHAT[w].valueHint}`).join('\n')}
exists и absent — без value; длина списка — путь «data.items.length». Итог — в ответе http_run и в отчёте прогона папки; чтобы прогон останавливался на непрошедшей, у папки stopOn включает check.`,
    request: {
      fields: { checks: { type: 'array', description: 'Проверки ответа (заменяют прежние)', items: { type: 'object', properties: { what: { type: 'string', enum: [...HTTP_CHECK_WHATS] }, path: text, op: { type: 'string', enum: [...HTTP_CHECK_OPS] }, value: text }, required: ['what'] } } },
      apply: (r, a) => void (a.checks && (r.checks = checksOf(a.checks))),
      tell: (r) => (r.checks?.length ? ['Проверки:', ...r.checks.map((c) => `  ${c.on ? '' : '(выкл.) '}${checkLabel(c)}`)].join('\n') : ''),
    },
  },
}
