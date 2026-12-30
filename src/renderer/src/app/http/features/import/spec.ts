import { toolDoc } from '../../../../../../shared/agent/spec/toolDoc'
import type { HttpFeature } from '../../httpFeature'

/** Requests brought in: a cURL command, a Postman file (the site's API — from the browser). */
export const spec: HttpFeature = {
  order: 130,
  label: 'Импорт',
  words: ['импорт', 'import', 'postman', 'swagger', 'openapi', 'curl'],
  relates: ['panel:map'],
  about: 'запросы из команды cURL; из файлов Postman и со страниц Swagger, Scalar, Redoc',
  ai: {
    guide: `http_import_curl создаёт запрос из команды cURL (bash или cmd): адрес, заголовки, тело, авторизация; что не перенеслось — скажет.
Файлы Postman загружает пользователь: «+» → «Импорт из Postman». Операции со страниц Swagger, Scalar и Redoc он переносит из раздела «Браузер» кнопкой «Скан API».`,
    tools: [
      {
        name: 'http_import_curl',
        access: 'write',
        description: toolDoc({ does: 'Создать запрос раздела HTTP из команды cURL', returns: 'запрос и что не перенеслось' }),
        inputSchema: { type: 'object', properties: { curl: { type: 'string' }, name: { type: 'string' }, folder: { type: 'string', description: 'id папки или путь «A/B» (создаётся)' } }, required: ['curl'] },
      },
    ],
  },
}
