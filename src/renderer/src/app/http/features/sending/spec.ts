import type { HttpFolder, HttpRequest } from '../../../../../../shared/http'
import { CERT_KINDS, HTTP_SWITCH_IDS, HTTP_SWITCHES, newCert, optionsCount, STREAM_LIMIT_IDS, STREAM_LIMIT_LABEL, STREAM_LIMITS, streamLimitOf, TIMEOUT_LIMITS, timeoutOf, type HttpCert, type HttpOptions, type HttpSwitch } from '../../../../../../shared/httpOptions'
import { oneOf } from '../../agentArgs'
import type { AgentArgs, HttpFeature, NodePart } from '../../httpFeature'

const text = { type: 'string' }
const FIELDS = {
  options: {
    type: 'object',
    description: 'Как отправлять (null в поле — вернуть «как в папке»)',
    properties: {
      timeoutSec: { type: ['number', 'null'] },
      ...Object.fromEntries(STREAM_LIMIT_IDS.map((k) => [k, { type: ['number', 'null'], description: STREAM_LIMIT_LABEL[k] }])),
      ...Object.fromEntries(HTTP_SWITCH_IDS.map((k) => [k, { type: ['boolean', 'null'], description: HTTP_SWITCHES[k].label }])),
      cert: { type: ['object', 'null'], properties: { kind: { type: 'string', enum: [...CERT_KINDS] }, file: text, key: text, pass: text } },
    },
  },
}
/** The options an agent gives over those there; null — taken away. */
function applyOptions(was: HttpOptions | undefined, a: Record<string, unknown>): HttpOptions {
  const out: HttpOptions = { ...was }
  if (a.timeoutSec !== undefined) out.timeoutSec = timeoutOf(a.timeoutSec)
  for (const k of STREAM_LIMIT_IDS) if (a[k] !== undefined) out[k] = streamLimitOf(k, a[k])
  for (const k of HTTP_SWITCH_IDS) if (a[k] !== undefined) out[k] = a[k] === null ? undefined : !!a[k]
  if (a.cert !== undefined) {
    const c = a.cert as Partial<HttpCert> | null
    out.cert = c ? { ...newCert(), ...out.cert, ...c, kind: oneOf(CERT_KINDS, c.kind ?? out.cert?.kind ?? 'pfx', 'Сертификат') } : undefined
  }
  return out
}
function tell(o: HttpOptions | undefined): string {
  if (!optionsCount(o)) return ''
  const yes = (k: HttpSwitch) => (o![k] === undefined ? '' : `${HTTP_SWITCHES[k].label.toLowerCase()}: ${o![k] ? 'да' : 'нет'}`)
  return `Отправка: ${[o!.timeoutSec ? `ждать ${o!.timeoutSec} с` : '', ...STREAM_LIMIT_IDS.map((k) => (o![k] ? `${STREAM_LIMIT_LABEL[k].toLowerCase()}: ${o![k]}` : '')), ...HTTP_SWITCH_IDS.map(yes), o!.cert ? `сертификат клиента: ${o!.cert.kind === 'none' ? 'нет' : o!.cert.file || 'не выбран'}` : ''].filter(Boolean).join('; ')}`
}
const part = <T extends HttpRequest | HttpFolder>(): NodePart<T> => ({
  fields: FIELDS,
  apply: (n, a: AgentArgs) => void (a.options && (n.options = applyOptions(n.options, a.options as Record<string, unknown>))),
  tell: (n) => tell(n.options),
})
const count = (n: { options?: HttpOptions }) => optionsCount(n.options)

/** How a request goes out: the time to wait, redirects, certificates, the built-in browser's cookies. */
export const spec: HttpFeature = {
  order: 70,
  label: 'Отправка',
  words: ['отправка', 'редиректы', 'redirects', 'сертификаты', 'certificates', 'куки', 'cookies', 'timeout'],
  about: 'время ожидания, редиректы, сертификаты, куки встроенного браузера',
  requestTabs: [{ id: 'sending', order: 80, label: 'Отправка', count }],
  folderTabs: [{ id: 'sending', order: 70, label: 'Отправка', count }],
  ai: {
    guide: `options у запроса или папки; не заданное берётся от ближней папки, дальше — по умолчанию.
- timeoutSec — ${TIMEOUT_LIMITS.min}…${TIMEOUT_LIMITS.max} с (по умолчанию — из настроек раздела).
- streamSec (до ${STREAM_LIMITS.streamSec.max} с) и streamMax — предел для ответа, который идёт сообщениями (SSE, WebSocket): сколько секунд слушать, сколько сообщений принять.
- redirects false — показать сам ответ 3xx, а не страницу, на которую он ведёт.
- verify false — не проверять сертификат сервера: только для стенда с самоподписанным сертификатом и когда об этом просит пользователь.
- cookies true — отправить куки, с которыми адрес открыт во встроенном браузере: запрос идёт от имени вошедшего там пользователя. Включай, когда он об этом просит. Куки из ответа в браузер не попадают.
- cert — сертификат клиента: {kind: pfx, file, pass} или {kind: pem, file, key, pass}; none — не отправлять здесь.`,
    request: part<HttpRequest>(),
    folder: part<HttpFolder>(),
  },
}
