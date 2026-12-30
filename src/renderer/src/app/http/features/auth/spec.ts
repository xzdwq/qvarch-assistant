import { newAuth, type HttpFolder, type HttpRequest } from '../../../../../../shared/http'
import { API_KEY_IN, HTTP_AUTH_TYPES, setAuthType, type HttpApiKey, type HttpAuth } from '../../../../../../shared/httpAuth'
import { newOauth, OAUTH_FLOWS, OAUTH_SERVERS, type OAuthConfig } from '../../../../../../shared/httpOauth'
import { oneOf } from '../../agentArgs'
import type { AgentArgs, HttpFeature, NodePart } from '../../httpFeature'

/** What an agent gives for an authorization: the fields it sets only. */
interface AuthInput {
  type?: string
  token?: string
  user?: string
  pass?: string
  apiKey?: Partial<HttpApiKey>
  oauth?: Partial<OAuthConfig>
}
const OWN_FIELDS = ['token', 'user', 'pass'] as const
/** OAuth settings: a text field each, but the kind of the server and the way in. */
const OAUTH_FIELDS = Object.keys(newOauth()) as Array<keyof OAuthConfig>
const text = { type: 'string' }
const FIELDS = {
  auth: {
    type: 'object',
    description: 'Авторизация (виды и поля OAuth — http_guide auth)',
    properties: { type: { type: 'string', enum: [...HTTP_AUTH_TYPES] }, token: text, user: text, pass: text, apiKey: { type: 'object', properties: { name: text, value: text, in: { type: 'string', enum: [...API_KEY_IN] } } }, oauth: { type: 'object' } },
  },
}

function applyAuth(auth: HttpAuth, a: AuthInput): void {
  setAuthType(auth, a.type ? oneOf(HTTP_AUTH_TYPES, a.type, 'Авторизация') : auth.type)
  for (const k of OWN_FIELDS) if (a[k] !== undefined) auth[k] = String(a[k])
  if (a.apiKey && auth.apiKey) Object.assign(auth.apiKey, a.apiKey, { in: oneOf(API_KEY_IN, a.apiKey.in ?? auth.apiKey.in, 'Место ключа') })
  if (!a.oauth || !auth.oauth) return
  const o = auth.oauth
  const unknown = Object.keys(a.oauth).filter((k) => !OAUTH_FIELDS.includes(k as keyof OAuthConfig))
  if (unknown.length) throw new Error(`Нет полей OAuth: ${unknown.join(', ')}. Есть: ${OAUTH_FIELDS.join(', ')}`)
  Object.assign(o, a.oauth, { server: oneOf(OAUTH_SERVERS, a.oauth.server ?? o.server, 'Сервер входа'), flow: oneOf(OAUTH_FLOWS, a.oauth.flow ?? o.flow, 'Способ входа') })
}
/** (no secret is said: what it is, and where it goes) */
const tell = (auth: HttpAuth | undefined, own: string): string => {
  if (!auth || auth.type === 'none') return ''
  if (auth.type === 'inherit') return own
  const o = auth.type === 'oauth2' ? auth.oauth : undefined
  return `Авторизация: ${auth.type}${o ? ` (${o.server}, ${o.flow}${o.clientId ? `, клиент ${o.clientId}` : ''})` : ''}`
}
const part = <T extends HttpRequest | HttpFolder>(inherited: string): NodePart<T> => ({
  fields: FIELDS,
  apply: (n, a: AgentArgs) => void (a.auth && applyAuth((n.auth ??= newAuth()), a.auth as AuthInput)),
  tell: (n) => tell(n.auth, inherited),
})
const isSet = (n: { auth?: HttpAuth }) => (n.auth && n.auth.type !== 'none' && n.auth.type !== 'inherit' ? 1 : 0)

/** The authorization of a request or a folder: Bearer, Basic, an API key, OAuth 2 / Keycloak. */
export const spec: HttpFeature = {
  order: 30,
  label: 'Авторизация',
  words: ['авторизация', 'auth', 'authorization', 'bearer', 'basic', 'oauth', 'keycloak', 'токен', 'token'],
  about: 'Bearer, Basic, API-ключ, OAuth 2 и Keycloak — у запроса или общая у папки',
  requestTabs: [{ id: 'auth', order: 30, label: 'Авторизация', count: isSet }],
  folderTabs: [{ id: 'auth', order: 30, label: 'Авторизация', count: isSet, prepare: (f) => void (f.auth ??= newAuth()) }],
  ai: {
    guide: `auth: {type, …}. Виды: ${HTTP_AUTH_TYPES.join(', ')}.
- inherit — от ближайшей папки, где она задана (так у новых запросов); none — без авторизации. Общую задавай на папке.
- bearer — token; basic — user, pass; apikey — apiKey {name, value, in: ${API_KEY_IN.join(' | ')}}.
- Секрет — переменной: token: "{{token}}", а её значение — http_vars_set с secret. Прочитать сохранённый секрет нельзя.
- oauth2 — токен получает и обновляет приложение, у каждого окружения свой. oauth: ${OAUTH_FIELDS.join(', ')}.
  server: ${OAUTH_SERVERS.join(' | ')}; для keycloak — base, realm, clientId (до версии 17 адрес кончается на /auth).
  flow: ${OAUTH_FLOWS.join(' | ')}. browser — вход на странице сервера: «Получить токен» нажимает пользователь, попроси его.`,
    request: part<HttpRequest>('Авторизация: из папки'),
    folder: part<HttpFolder>(''),
  },
}
