import { fill } from './httpFill'
import { newOauth, type OAuthConfig } from './httpOauth'

/** `inherit` — the nearest folder's; a folder's own «inherit» — the one above it. */
export const HTTP_AUTH_TYPES = ['inherit', 'none', 'bearer', 'basic', 'apikey', 'oauth2'] as const
export type HttpAuthType = (typeof HTTP_AUTH_TYPES)[number]
export const API_KEY_IN = ['header', 'query'] as const
export interface HttpApiKey {
  name: string
  value: string
  in: (typeof API_KEY_IN)[number]
}
export interface HttpAuth {
  type: HttpAuthType
  token: string
  user: string
  pass: string
  apiKey?: HttpApiKey
  oauth?: OAuthConfig
}
export const newAuth = (type: HttpAuthType = 'inherit'): HttpAuth => ({ type, token: '', user: '', pass: '' })
/** Another kind picked: its fields made, the other kinds' kept (picked back — they are there). */
export function setAuthType(a: HttpAuth, type: HttpAuthType): void {
  a.type = type
  if (type === 'apikey') a.apiKey ??= { name: 'X-API-Key', value: '', in: 'header' }
  if (type === 'oauth2') a.oauth ??= newOauth()
}

type Pairs = Array<[string, string]>
interface AuthRule {
  label: string
  /** The headers it adds (one set by hand wins). */
  headers: (a: HttpAuth, vars: Record<string, string>) => Pairs
  /** The address's params it adds. */
  params?: (a: HttpAuth, vars: Record<string, string>) => Pairs
}
const bearer = (token: string): Pairs => (token ? [['Authorization', `Bearer ${token}`]] : [])
const apiKeyPair = (a: HttpAuth, vars: Record<string, string>, where: HttpApiKey['in']): Pairs => (a.apiKey?.in === where && a.apiKey.name ? [[fill(a.apiKey.name, vars), fill(a.apiKey.value, vars)]] : [])
/** How each authorization is named and what it adds to a request. */
export const HTTP_AUTH: Record<HttpAuthType, AuthRule> = {
  inherit: { label: 'Из папки', headers: () => [] },
  none: { label: 'Нет', headers: () => [] },
  bearer: { label: 'Bearer', headers: (a, vars) => bearer(fill(a.token, vars)) },
  basic: { label: 'Basic', headers: (a, vars) => [['Authorization', `Basic ${btoaUtf8(`${fill(a.user, vars)}:${fill(a.pass, vars)}`)}`]] },
  apikey: { label: 'API-ключ', headers: (a, vars) => apiKeyPair(a, vars, 'header'), params: (a, vars) => apiKeyPair(a, vars, 'query') },
  // (a run puts the token got in its place as a Bearer one; a copied command shows where it goes)
  oauth2: { label: 'OAuth 2', headers: () => bearer('<access_token>') },
}

/** The places in an authorization that are secrets: kept encrypted on disk. */
export const AUTH_SECRETS: Record<string, { get: (a: HttpAuth) => string | undefined; set: (a: HttpAuth, v: string) => void }> = {
  token: { get: (a) => a.token, set: (a, v) => void (a.token = v) },
  pass: { get: (a) => a.pass, set: (a, v) => void (a.pass = v) },
  apiKey: { get: (a) => a.apiKey?.value, set: (a, v) => void (a.apiKey && (a.apiKey.value = v)) },
  clientSecret: { get: (a) => a.oauth?.clientSecret, set: (a, v) => void (a.oauth && (a.oauth.clientSecret = v)) },
  password: { get: (a) => a.oauth?.password, set: (a, v) => void (a.oauth && (a.oauth.password = v)) },
}

function btoaUtf8(s: string): string {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin)
}
