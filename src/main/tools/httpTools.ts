import { HTTP_AUTH_TYPES, HTTP_BODY_MODES, HTTP_METHODS, type HttpMethod } from '../../shared/http'
import { SAFE_HTTP_METHODS } from '../../shared/httpAgent'
import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { str } from './toolArgs'
import { toolDoc } from '../../shared/agent/spec/toolDoc'

const kvSchema = { type: 'object', additionalProperties: { type: 'string' } }
const REQUEST_REF = { type: 'string', description: 'id или имя запроса' } as const

/** The HTTP section: saved requests, run with the collection's variables. */
export const toolModule: ToolModule = {
  area: 'http', about: 'HTTP-запросы: коллекция и запуск',
  tools: httpTools,
  rules: [{ id: 'http.save', text: 'Запрос, нужный пользователю, — в раздел HTTP (http_save, общие значения — {{переменные}}), проверка — http_run; изменяющие методы выполняются с его подтверждением.' }],
}

/**
 * The HTTP section (a small Postman: requests in folders, `{{variables}}`, scripts): the collection read, a request
 * made / changed there, a saved request run with the collection's variables — the person sees all of it in the
 * section (the request picked, the response under it). The window does it: the open section keeps the collection.
 */
export function httpTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'http_list',
      access: 'read',
      description: toolDoc({ does: 'Коллекция раздела HTTP', returns: 'папки и запросы (метод, имя, адрес, id), имена переменных {{…}}' }),
      inputSchema: { type: 'object', properties: {} },
      run: () => c.ui<string>('httpList', {}),
    },
    {
      name: 'http_get',
      access: 'read',
      description: toolDoc({ does: 'Запрос раздела HTTP целиком', returns: 'параметры, заголовки, авторизация, тело, скрипты' }),
      inputSchema: { type: 'object', properties: { ref: REQUEST_REF }, required: ['ref'] },
      run: (a) => c.ui<string>('httpGet', { ref: str(a.ref, 'ref', 300) }),
    },
    {
      name: 'http_save',
      access: 'write',
      description: toolDoc({ does: 'Создать запрос в разделе HTTP (без id) или изменить (id): заданные поля меняются, остальные остаются; в адресе и полях можно {{переменные}}', returns: 'сохранённый запрос (он выделяется в разделе)', rules: ['http.save'] }),
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          folder: { type: 'string', description: 'id папки или путь «A/B» (создаётся)' },
          name: { type: 'string' },
          method: { type: 'string', enum: [...HTTP_METHODS] },
          url: { type: 'string' },
          params: kvSchema,
          headers: kvSchema,
          body: { description: 'JSON или текст. В JSON значение {{переменной}} внутри строки ("{{x}}", "id-{{x}}") экранируется само — вручную не экранируй; вне кавычек подставляется как есть (число, объект, массив)' },
          bodyMode: { type: 'string', enum: [...HTTP_BODY_MODES] },
          auth: { type: 'object', properties: { type: { type: 'string', enum: [...HTTP_AUTH_TYPES] }, token: { type: 'string' }, user: { type: 'string' }, pass: { type: 'string' } } },
        },
      },
      run: (a) => c.ui<string>('httpSave', a),
    },
    {
      name: 'http_delete',
      access: 'write',
      risk: 'risky',
      description: toolDoc({ does: 'Удалить из раздела HTTP запрос или папку (со всем, что в ней) — после подтверждения пользователя' }),
      inputSchema: { type: 'object', properties: { ref: { type: 'string', description: 'Запрос — id или имя; папка — id' } }, required: ['ref'] },
      run: (a) => c.ui<string>('httpDelete', { ref: str(a.ref, 'ref', 300) }),
    },
    {
      name: 'http_run',
      access: 'run',
      // (a request that may change the server's data — the person's yes first)
      risk: async (a) => (SAFE_HTTP_METHODS.has(await methodOf(c, a)) ? 'write' : 'risky'),
      description: toolDoc({ does: 'Выполнить сохранённый запрос раздела HTTP — с переменными коллекции, его запросами и скриптами «перед»; переменные, заданные скриптами, сохраняются', returns: 'ответ (виден и в разделе)', rules: ['http.save'] }),
      inputSchema: { type: 'object', properties: { ref: REQUEST_REF }, required: ['ref'] },
      run: (a) => c.ui<string>('httpRun', { ref: str(a.ref, 'ref', 300) }),
    },
  ]
}

/** The method of the request a call names (unknown — as an unsafe one). */
async function methodOf(c: ToolCtx, a: Record<string, unknown>): Promise<HttpMethod> {
  const text = await c.ui<string>('httpGet', { ref: String(a.ref ?? '') }).catch(() => '')
  return HTTP_METHODS.find((m) => text.startsWith(`${m} `)) ?? 'DELETE'
}
