import { toolDoc } from '../../../../../../shared/agent/spec/toolDoc'
import { TIMEOUT_LIMITS } from '../../../../../../shared/httpOptions'
import { KV_SCHEMA } from '../../agentArgs'
import type { HttpFeature } from '../../httpFeature'

/** What every request of the section goes with. */
export const spec: HttpFeature = {
  order: 140,
  label: 'Настройки раздела',
  words: ['настройки http', 'user-agent', 'время ожидания', 'timeout'],
  about: 'общие для всех запросов: User-Agent, заголовки, время ожидания',
  ai: {
    guide: `http_settings без параметров читает настройки, с ними — меняет заданные: userAgent, headers (целиком), timeoutSec (${TIMEOUT_LIMITS.min}…${TIMEOUT_LIMITS.max}).
Действуют на все запросы раздела, даже вне папок; заданное в папке или запросе важнее. Общее для части запросов — в папку (http_folder_save).`,
    tools: [
      {
        name: 'http_settings',
        access: 'write',
        description: toolDoc({ does: 'Прочитать или изменить общие настройки запросов раздела HTTP', returns: 'настройки' }),
        inputSchema: { type: 'object', properties: { userAgent: { type: 'string' }, headers: KV_SCHEMA, timeoutSec: { type: 'number' } } },
      },
    ],
  },
}
