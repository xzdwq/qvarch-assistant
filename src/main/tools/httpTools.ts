import { HTTP_AUTH_TYPES, HTTP_BODY_MODES, HTTP_METHODS, type HttpMethod } from '../../shared/http'
import { SAFE_HTTP_METHODS } from '../../shared/httpAgent'
import type { McpTool } from '../mcp'
import type { ToolCtx } from '../mcpTools'
import { str } from './toolArgs'

const kvSchema = { type: 'object', additionalProperties: { type: 'string' } }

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
      description: 'Коллекция раздела HTTP: папки и запросы (метод, имя, адрес, id), имена переменных {{…}}.',
      inputSchema: { type: 'object', properties: {} },
      run: () => c.ui<string>('httpList', {}),
    },
    {
      name: 'http_get',
      access: 'read',
      description: 'Запрос раздела HTTP целиком: параметры, заголовки, авторизация, тело, скрипты. ref — id или имя.',
      inputSchema: { type: 'object', properties: { ref: { type: 'string' } }, required: ['ref'] },
      run: (a) => c.ui<string>('httpGet', { ref: str(a.ref, 'ref', 300) }),
    },
    {
      name: 'http_save',
      access: 'write',
      description: `Создать запрос в разделе HTTP (без id) или изменить (id): заданные поля меняются, остальные остаются. folder — id папки или путь «A/B» (создаётся). В адресе и полях можно {{переменные}}. method — ${HTTP_METHODS.join(' | ')}; body — JSON или текст (bodyMode — ${HTTP_BODY_MODES.join(' | ')}); auth.type — ${HTTP_AUTH_TYPES.join(' | ')}. Запрос выделяется в разделе.`,
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          folder: { type: 'string' },
          name: { type: 'string' },
          method: { type: 'string', enum: [...HTTP_METHODS] },
          url: { type: 'string' },
          params: kvSchema,
          headers: kvSchema,
          body: {},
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
      description: 'Удалить из раздела HTTP запрос (id или имя) или папку (id, со всем, что в ней) — после подтверждения пользователя.',
      inputSchema: { type: 'object', properties: { ref: { type: 'string' } }, required: ['ref'] },
      run: (a) => c.ui<string>('httpDelete', { ref: str(a.ref, 'ref', 300) }),
    },
    {
      name: 'http_run',
      access: 'run',
      // (a request that may change the server's data — the person's yes first)
      risk: async (a) => (SAFE_HTTP_METHODS.has(await methodOf(c, a)) ? 'write' : 'risky'),
      description: 'Выполнить сохранённый запрос раздела HTTP (с переменными коллекции, его запросами и скриптами «перед»). Ответ виден в разделе; переменные, заданные скриптами, сохраняются. ref — id или имя.',
      inputSchema: { type: 'object', properties: { ref: { type: 'string' } }, required: ['ref'] },
      run: (a) => c.ui<string>('httpRun', { ref: str(a.ref, 'ref', 300) }),
    },
  ]
}

/** The method of the request a call names (unknown — as an unsafe one). */
async function methodOf(c: ToolCtx, a: Record<string, unknown>): Promise<HttpMethod> {
  const text = await c.ui<string>('httpGet', { ref: String(a.ref ?? '') }).catch(() => '')
  return HTTP_METHODS.find((m) => text.startsWith(`${m} `)) ?? 'DELETE'
}
