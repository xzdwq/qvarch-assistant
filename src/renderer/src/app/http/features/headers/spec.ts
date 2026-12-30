import type { HttpFolder, HttpKV, HttpRequest } from '../../../../../../shared/http'
import { KV_SCHEMA, kvText, rowsOf } from '../../agentArgs'
import type { HttpFeature, NodePart } from '../../httpFeature'

const FIELDS = { headers: KV_SCHEMA }
const tell = (rows: HttpKV[] | undefined) => (rows?.some((h) => h.key) ? ['Заголовки:', ...kvText(rows)].join('\n') : '')
const part = <T extends HttpRequest | HttpFolder>(): NodePart<T> => ({ fields: FIELDS, apply: (n, a) => void (a.headers && (n.headers = rowsOf(a.headers))), tell: (n) => tell(n.headers) })
const count = (n: { headers?: HttpKV[] }) => n.headers?.filter((h) => h.on && h.key).length ?? 0

/** Headers of a request, and those a folder adds to each of its requests. */
export const spec: HttpFeature = {
  order: 20,
  label: 'Заголовки',
  words: ['заголовки', 'headers'],
  about: 'заголовки запроса и общие заголовки папки',
  requestTabs: [{ id: 'headers', order: 20, label: 'Заголовки', count }],
  folderTabs: [{ id: 'headers', order: 20, label: 'Заголовки', count, prepare: (f) => void (f.headers ??= []) }],
  ai: {
    guide: `headers — {имя: значение}, задаются целиком (прежние заменяются).
- Заголовок запроса важнее заголовка папки, ближняя папка важнее дальней, ниже всех — общие из настроек раздела.
- Content-Type ставится по виду тела, Authorization — вкладкой «Авторизация»; вручную — только когда нужен другой.
- Повторяющееся в каждом запросе — в папку (http_folder_save), а не в каждый запрос.`,
    request: part<HttpRequest>(),
    folder: part<HttpFolder>(),
  },
}
