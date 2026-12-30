import { BODY_MODES, HTTP_BODY_MODES, kv, type HttpBody, type HttpBodyMode } from '../../../../../../shared/http'
import { isSocketRequest } from '../../../../../../shared/httpSocket'
import { KV_SCHEMA, kvText, oneOf, rowsOf } from '../../agentArgs'
import type { AgentArgs, HttpFeature } from '../../httpFeature'

/** GraphQL is a feature of its own: its fields, its words. */
const MODES = HTTP_BODY_MODES.filter((m) => m !== 'graphql')
/** The modes whose body is rows. */
const isForm = (m: HttpBodyMode) => m === 'urlencoded' || m === 'form'
const guessed = (body: unknown): HttpBodyMode => (typeof body === 'string' && !/^\s*[[{]/.test(body) ? 'raw' : 'json')

function applyBody(b: HttpBody, a: AgentArgs): void {
  const asked = a.bodyMode === undefined ? undefined : oneOf(MODES, a.bodyMode, 'Вид тела')
  if (asked) b.mode = asked
  if (a.body !== undefined) {
    const mode = asked ?? guessed(a.body)
    if (!BODY_MODES[mode].isText) throw new Error(`Тело «${mode}» — не текст: поля формы — form (и files), файл — bodyFile`)
    b.mode = mode
    b.text = typeof a.body === 'string' ? a.body : JSON.stringify(a.body, null, 2)
  }
  if (a.rawType !== undefined) b.rawType = String(a.rawType)
  if (a.form || a.files) {
    const mode = asked ?? (a.files ? 'form' : isForm(b.mode) ? b.mode : 'urlencoded')
    if (!isForm(mode)) throw new Error('form — поля формы: bodyMode — urlencoded или form')
    if (a.files && mode !== 'form') throw new Error('Файлы отправляются только в form (multipart/form-data)')
    b.mode = mode
    b.rows = [...rowsOf(a.form), ...Object.entries((a.files ?? {}) as Record<string, unknown>).map(([k, path]) => ({ ...kv(k, String(path)), file: true }))]
  }
  if (a.bodyFile !== undefined) {
    b.mode = 'file'
    b.file = String(a.bodyFile)
  }
}
function tellBody(b: HttpBody): string {
  if (b.mode === 'none' || b.mode === 'graphql') return ''
  if (b.mode === 'file') return `Тело — файл: ${b.file || 'не выбран'}`
  return BODY_MODES[b.mode].isText ? `Тело (${b.mode}):\n${b.text}` : [`Тело (${b.mode}):`, ...kvText(b.rows)].join('\n')
}

/** The request's body: JSON, a text, a form (with files), a file. */
export const spec: HttpFeature = {
  order: 40,
  label: 'Тело',
  words: ['тело запроса', 'body', 'json', 'form-data', 'файл в запросе'],
  about: 'JSON, текст, поля формы с файлами, файл целиком',
  requestTabs: [{ id: 'body', order: 40, label: 'Тело', count: (r) => (r.body.mode === 'none' ? 0 : 1), shown: (r, vars) => !isSocketRequest(r, vars) }],
  ai: {
    guide: `Тело запроса — одно из:
- body — JSON (объектом или текстом) или простой текст; вид угадывается, иначе bodyMode: json | raw, для raw — rawType («application/xml»).
  В JSON значение {{переменной}} внутри строки ("{{x}}", "id-{{x}}") экранируется само — вручную не экранируй; вне кавычек подставляется как есть (число, объект, массив).
- form — {поле: значение}: x-www-form-urlencoded; с bodyMode form или с files — multipart/form-data.
- files — {поле: путь к файлу на компьютере}; bodyFile — путь: файл уходит телом целиком. Файл читается в момент отправки. Бери только файлы, которые назвал пользователь.
- bodyMode none — без тела. У GET и HEAD тело не отправляется.`,
    request: {
      fields: {
        body: { description: 'JSON или текст' },
        bodyMode: { type: 'string', enum: MODES },
        rawType: { type: 'string', description: 'Content-Type текста' },
        form: KV_SCHEMA,
        files: { ...KV_SCHEMA, description: 'Поле формы → путь к файлу' },
        bodyFile: { type: 'string', description: 'Путь к файлу — телом' },
      },
      apply: (r, a) => applyBody(r.body, a),
      tell: (r) => tellBody(r.body),
    },
  },
}
