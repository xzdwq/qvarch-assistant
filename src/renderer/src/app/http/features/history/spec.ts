import { toolDoc } from '../../../../../../shared/agent/spec/toolDoc'
import { HISTORY_LIMITS } from '../../../../../../shared/httpAnswer'
import { REQUEST_REF } from '../../agentArgs'
import type { HttpFeature } from '../../httpFeature'

/** The kept runs of each request. */
export const spec: HttpFeature = {
  order: 100,
  label: 'История ответов',
  words: ['история ответов', 'history', 'прошлые ответы'],
  about: 'прошлые ответы запроса: когда, в каком окружении, статус, тело',
  ai: {
    guide: `Каждый запуск запроса коллекции хранится зашифрованным: последние ${HISTORY_LIMITS.perRequest} на запрос, не дольше ${HISTORY_LIMITS.days} дней.
- http_history с ref — список (id, время, окружение, статус); с id — сам ответ.
- Что изменилось между запусками — http_compare: он принимает id из истории.
- История может быть выключена; включает, выключает и очищает её пользователь — часы над ответом.`,
    tools: [
      {
        name: 'http_history',
        access: 'read',
        description: toolDoc({ does: 'Прошлые ответы запроса раздела HTTP', returns: 'список запусков, а с id — ответ этого запуска' }),
        inputSchema: { type: 'object', properties: { ref: REQUEST_REF, id: { type: 'string', description: 'Запуск из списка' } }, required: ['ref'] },
      },
    ],
  },
}
