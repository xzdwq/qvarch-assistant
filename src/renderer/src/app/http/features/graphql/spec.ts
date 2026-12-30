import { toolDoc } from '../../../../../../shared/agent/spec/toolDoc'
import { pickBodyMode, type HttpBody, type HttpRequest } from '../../../../../../shared/http'
import { REQUEST_REF } from '../../agentArgs'
import type { HttpFeature } from '../../httpFeature'

const text = { type: 'string' }
/** What an agent gives of a GraphQL request. */
interface GraphqlArg {
  query?: unknown
  variables?: unknown
  operation?: unknown
}
const asText = (v: unknown): string => (typeof v === 'string' ? v : v === null ? '' : JSON.stringify(v, null, 2))
function applyGraphql(r: HttpRequest, a: GraphqlArg): void {
  pickBodyMode(r, 'graphql')
  if (a.query !== undefined) r.body.text = String(a.query)
  if (a.variables !== undefined) r.body.variables = asText(a.variables)
  if (a.operation !== undefined) r.body.operation = asText(a.operation) || undefined
}
const tellGraphql = (b: HttpBody): string =>
  b.mode === 'graphql' ? [`GraphQL${b.operation ? `, операция ${b.operation}` : ''}:`, b.text, ...(b.variables?.trim() ? [`Переменные GraphQL: ${b.variables}`] : [])].join('\n') : ''

/** GraphQL: a body kind of its own — the document, its variables, the server's schema, the browser's sign-in. */
export const spec: HttpFeature = {
  order: 45,
  label: 'GraphQL',
  words: ['graphql', 'gql', 'схема', 'schema'],
  relates: ['block:http'],
  about: 'запрос GraphQL с переменными, схема сервера, вход из встроенного браузера',
  ai: {
    guide: `graphql: {query, variables, operation} — тело становится GraphQL, метод — POST.
- variables — объект; {{переменные}} раздела работают и в query, и в variables. operation — имя, если операций несколько. Операциям давай имена: часть серверов безымянные не принимает.
- Подписки (subscription) не поддерживаются.
- Чего просить — по схеме: http_graphql_schema с ref — сколько в ней операций; search — найти операции по слову; field — готовый запрос с переменными; type — описание типа. Схема бывает огромной: не угадывай поля, ищи.
- Ошибки GraphQL приходят с ответом 200: они в «Ошибки в ответе», прогон папки считает их ошибкой.
- Авторизация: заданная в запросе или папке — главная. Если её нет, запрос сам берёт сеанс этого сайта из встроенного браузера и сначала проверяет, что там вошли. Не вошли — запрос не отправится: попроси пользователя войти в разделе «Браузер»; войти за него нельзя.
- options.cookies false — не брать сеанс браузера (открытый API).
- mutation меняет данные сервера от имени пользователя: только по его просьбе. query ничего не меняет, хоть и отправляется POST.`,
    tools: [
      {
        name: 'http_graphql_schema',
        access: 'read',
        description: toolDoc({ does: 'Схема GraphQL-сервера запроса раздела HTTP: поиск операций, готовый запрос, описание типа', returns: 'найденные операции, текст запроса или тип' }),
        inputSchema: {
          type: 'object',
          properties: {
            ref: REQUEST_REF,
            search: { ...text, description: 'Слово в имени или описании операции' },
            field: { ...text, description: 'Операция: готовый запрос для неё' },
            type: { ...text, description: 'Имя типа' },
            refresh: { type: 'boolean', description: 'Загрузить схему заново' },
          },
          required: ['ref'],
        },
      },
    ],
    request: {
      fields: { graphql: { type: 'object', properties: { query: text, variables: { type: ['object', 'string', 'null'] }, operation: { type: ['string', 'null'] } } } },
      apply: (r, a) => void (a.graphql && applyGraphql(r, a.graphql as GraphqlArg)),
      tell: (r) => tellGraphql(r.body),
    },
  },
}
