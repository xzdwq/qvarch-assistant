import { toolDoc } from '../../../../../../shared/agent/spec/toolDoc'
import { REQUEST_REF } from '../../agentArgs'
import type { HttpFeature } from '../../httpFeature'
import { AGENT_CODE_LANGS } from './agent'

/** A request copied: as cURL, as code, by parts. */
export const spec: HttpFeature = {
  order: 120,
  label: 'Копирование и код',
  words: ['копировать как curl', 'curl', 'код запроса', 'snippet'],
  about: 'запрос командой cURL или кодом на JavaScript и Python',
  ai: {
    guide: `http_code отдаёт запрос таким, каким он уходит (с заголовками и авторизацией папок): ${AGENT_CODE_LANGS.join(', ')}. js — fetch, python — библиотека requests.
Обычные переменные подставлены, секретные остаются {{именем}}, вписанные в запрос токены и пароли — <секрет>. Вместо токена OAuth 2 — <access_token>.`,
    tools: [
      {
        name: 'http_code',
        access: 'read',
        description: toolDoc({ does: 'Запрос раздела HTTP кодом: cURL, JavaScript (fetch), Python (requests)', returns: 'код; секреты в нём скрыты' }),
        inputSchema: { type: 'object', properties: { ref: REQUEST_REF, lang: { type: 'string', enum: [...AGENT_CODE_LANGS] } }, required: ['ref', 'lang'] },
      },
    ],
  },
}
