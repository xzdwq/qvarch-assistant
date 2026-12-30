import { toolDoc } from '../../../../../../shared/agent/spec/toolDoc'
import { KV_SCHEMA } from '../../agentArgs'
import type { HttpFeature } from '../../httpFeature'

const ENV = { type: 'string', description: 'Имя окружения; без него — общие' }

/** The variables: the common ones and each environment's; the environment picked, a protected one. */
export const spec: HttpFeature = {
  order: 90,
  label: 'Переменные и окружения',
  words: ['переменные', 'окружения', 'variables', 'environment', 'env', 'стенды'],
  about: 'переменные {{имя}}: общие и свои у каждого окружения; выбор окружения, защита боевого',
  ai: {
    guide: `{{имя}} берёт значение из выбранного окружения, а чего в нём нет — из общих. Одно имя в разных окружениях — разные значения: так запросы не меняются от стенда к стенду.
- http_vars — имена и значения; у секретов — только имена, прочитать их нельзя.
- http_vars_set — set {имя: значение}, remove [имена]; env — куда (без него — в общие). secret true — записать как секрет (токены, пароли): скрыт и зашифрован.
- http_env_save — создать окружение (name), переименовать (env + name), скопировать (from), выбрать (pick), защитить (protect).
- Защищённое окружение (боевой стенд): POST, PUT, PATCH, DELETE в нём отправляет только человек — из раздела HTTP, с подтверждением. Включить защиту можешь, снять — только человек. Не обходи её другим окружением или инструментом: скажи пользователю.
- Переменные из скриптов (qa.set) пишутся в окружение, если имя в нём есть, иначе — в общие.
- Те же переменные видит блок @http заметки; своё окружение у него — env=Имя в строке ограды.`,
    tools: [
      { name: 'http_vars', access: 'read', description: toolDoc({ does: 'Переменные раздела HTTP: общие и по окружениям', returns: 'имена и значения (у секретов — только имена)' }), inputSchema: { type: 'object', properties: { env: ENV } } },
      {
        name: 'http_vars_set',
        access: 'write',
        description: toolDoc({ does: 'Задать или удалить переменные раздела HTTP', returns: 'переменные после изменения' }),
        inputSchema: { type: 'object', properties: { env: ENV, set: KV_SCHEMA, secret: { type: 'boolean', description: 'Заданные — секреты' }, remove: { type: 'array', items: { type: 'string' } } } },
      },
      {
        name: 'http_env_save',
        access: 'write',
        description: toolDoc({ does: 'Создать окружение раздела HTTP, переименовать, скопировать, выбрать для запросов, защитить', returns: 'окружения' }),
        inputSchema: {
          type: 'object',
          properties: { env: { type: 'string', description: 'Какое изменить (нет — новое)' }, name: { type: 'string' }, from: { type: 'string', description: 'Новое — копией этого' }, pick: { type: 'boolean', description: 'Запросы пойдут в нём' }, protect: { type: 'boolean' } },
        },
      },
      { name: 'http_env_delete', access: 'write', risk: 'risky', description: toolDoc({ does: 'Удалить окружение раздела HTTP со всеми его переменными' }), inputSchema: { type: 'object', properties: { env: { type: 'string' } }, required: ['env'] } },
    ],
  },
}
