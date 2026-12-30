import { toolDoc } from '../../../../../../shared/agent/spec/toolDoc'
import { EXAMPLE_LIMITS } from '../../../../../../shared/httpExamples'
import { REQUEST_REF } from '../../agentArgs'
import type { HttpFeature } from '../../httpFeature'

const WHICH = 'last — последний ответ, id запуска из http_history или имя примера'

/** Answers kept by name, and two answers compared. */
export const spec: HttpFeature = {
  order: 110,
  label: 'Примеры и сравнение',
  words: ['примеры ответов', 'examples', 'сравнение ответов'],
  about: 'сохранённые примеры ответов и сравнение двух ответов',
  requestTabs: [{ id: 'examples', order: 90, label: 'Примеры', count: (r) => r.examples?.length ?? 0 }],
  ai: {
    guide: `Пример — ответ, сохранённый с именем: образец того, каким он должен быть. Хранится зашифрованным вместе с запросом, до ${EXAMPLE_LIMITS.perRequest} на запрос; только текст, до ${EXAMPLE_LIMITS.bodyChars / 1000} тысяч знаков; куки и токены из заголовков не сохраняются.
- http_example_save — последний ответ запроса (сначала http_run) примером с именем.
- http_compare — чем right отличается от left: статус и строки тела (JSON — по структуре, порядок ключей не важен). ${WHICH}. По умолчанию — последний ответ против предыдущего.`,
    request: { fields: {}, apply: () => undefined, tell: (r) => (r.examples?.length ? `Примеры: ${r.examples.map((e) => `«${e.name}» (${e.status})`).join(', ')}` : '') },
    tools: [
      { name: 'http_example_save', access: 'write', description: toolDoc({ does: 'Сохранить последний ответ запроса раздела HTTP примером', returns: 'примеры запроса' }), inputSchema: { type: 'object', properties: { ref: REQUEST_REF, name: { type: 'string' } }, required: ['ref', 'name'] } },
      {
        name: 'http_compare',
        access: 'read',
        description: toolDoc({ does: 'Сравнить два ответа запроса раздела HTTP', returns: 'статусы и изменившиеся строки' }),
        inputSchema: { type: 'object', properties: { ref: REQUEST_REF, left: { type: 'string', description: `Было: ${WHICH}` }, right: { type: 'string', description: 'Стало: так же' } }, required: ['ref'] },
      },
    ],
  },
}
