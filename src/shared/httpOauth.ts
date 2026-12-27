import { fill, missingVars } from './httpFill'

/**
 * OAuth 2.0 / OpenID Connect for the HTTP section: how a token is asked for (Keycloak by its address and realm, any
 * OpenID server by its issuer, or the addresses by hand). Pure rules — the network and the sign-in window are main's.
 */
export const OAUTH_SERVERS = ['keycloak', 'oidc', 'manual'] as const
export type OAuthServer = (typeof OAUTH_SERVERS)[number]
export const OAUTH_FLOWS = ['browser', 'password', 'client'] as const
export type OAuthFlow = (typeof OAUTH_FLOWS)[number]

export interface OAuthConfig {
  server: OAuthServer
  flow: OAuthFlow
  /** Keycloak: its address and realm. */
  base: string
  realm: string
  /** OpenID: the issuer's address. */
  issuer: string
  /** By hand. */
  authUrl: string
  tokenUrl: string
  clientId: string
  clientSecret: string
  user: string
  password: string
  scope: string
  /** The address the server sends the browser back to (one the client allows; never opened — caught on the way). */
  redirect: string
}
export const DEFAULT_REDIRECT = 'http://localhost/callback'
export const newOauth = (): OAuthConfig => ({ server: 'keycloak', flow: 'browser', base: '', realm: '', issuer: '', authUrl: '', tokenUrl: '', clientId: '', clientSecret: '', user: '', password: '', scope: 'openid', redirect: '' })

/** A field of the settings: its name, how it is shown, whether it may stay empty. */
export interface OAuthField {
  key: Exclude<keyof OAuthConfig, 'server' | 'flow'>
  label: string
  hint?: string
  secret?: boolean
  optional?: boolean
}
/** What each kind of a server asks for. */
export const OAUTH_SERVER: Record<OAuthServer, { label: string; fields: (flow: OAuthFlow) => OAuthField[] }> = {
  keycloak: {
    label: 'Keycloak',
    fields: () => [
      { key: 'base', label: 'Адрес', hint: 'https://… (до версии 17 — с /auth на конце)' },
      { key: 'realm', label: 'Realm', hint: 'имя realm' },
    ],
  },
  oidc: { label: 'OpenID', fields: () => [{ key: 'issuer', label: 'Issuer', hint: 'https://… — где лежит /.well-known/openid-configuration' }] },
  manual: {
    label: 'Адреса вручную',
    fields: (flow) => [
      ...(flow === 'browser' ? [{ key: 'authUrl', label: 'Адрес входа', hint: 'https://…/authorize' } as const] : []),
      { key: 'tokenUrl', label: 'Адрес токена', hint: 'https://…/token' },
    ],
  },
}
const CLIENT: OAuthField = { key: 'clientId', label: 'Client ID' }
const SECRET: OAuthField = { key: 'clientSecret', label: 'Client secret', secret: true, optional: true, hint: 'если клиент не публичный' }
const SCOPE: OAuthField = { key: 'scope', label: 'Scope', optional: true, hint: 'openid' }
/** How a token is got: what each way asks for. */
export const OAUTH_FLOW: Record<OAuthFlow, { label: string; title: string; fields: OAuthField[] }> = {
  browser: {
    label: 'Через браузер',
    title: 'Страница входа сервера; вход из встроенного браузера подхватывается',
    fields: [CLIENT, SECRET, { key: 'redirect', label: 'Адрес возврата', optional: true, hint: `${DEFAULT_REDIRECT} — любой, разрешённый у клиента` }, SCOPE],
  },
  password: {
    label: 'Логин и пароль',
    title: 'Токен по логину и паролю (у клиента Keycloak включено Direct access grants)',
    fields: [CLIENT, SECRET, { key: 'user', label: 'Логин' }, { key: 'password', label: 'Пароль', secret: true }, SCOPE],
  },
  client: {
    label: 'От имени сервиса',
    title: 'Токен самого клиента по его секрету (client credentials)',
    fields: [CLIENT, { ...SECRET, optional: false, hint: undefined }, SCOPE],
  },
}
/** The fields the settings ask for now. */
export const oauthFields = (c: OAuthConfig): OAuthField[] => [...OAUTH_SERVER[c.server].fields(c.flow), ...OAUTH_FLOW[c.flow].fields]

/** The settings with the variables put in; what is missing — said (an empty field, a variable with no value). */
export function filledOauth(c: OAuthConfig, vars: Record<string, string>): OAuthConfig {
  const out = { ...c }
  for (const f of oauthFields(c)) {
    const raw = c[f.key] ?? ''
    const lost = missingVars(raw, vars)
    if (lost.length) throw new Error(`Авторизация, «${f.label}»: нет значения у {{${lost[0]}}}`)
    // (a password goes as it is: its spaces are its own)
    out[f.key] = f.secret ? fill(raw, vars) : fill(raw, vars).trim()
    if (!f.optional && !out[f.key]) throw new Error(`Авторизация: заполните «${f.label}»`)
  }
  return out
}

/**
 * Keycloak's issuer: an address copied from anywhere in it (`…/realms/x/account`, `…/admin/x/console`) is taken by
 * its root; the realm in it is used when none is given.
 */
export function keycloakIssuer(base: string, realm: string): string {
  const m = /^(.*?)\/(?:realms|admin)(?:\/([^/?#]+).*)?$/.exec(base.replace(/[?#].*$/, ''))
  const root = (m ? m[1] : base).replace(/\/+$/, '')
  return `${root}/realms/${realm ? encodeURIComponent(realm) : (m?.[2] ?? '')}`
}
/** Where the server describes its addresses (none — they are given by hand). */
const ISSUER: Record<OAuthServer, (c: OAuthConfig) => string | undefined> = {
  keycloak: (c) => keycloakIssuer(c.base, c.realm),
  oidc: (c) => c.issuer.replace(/\/\.well-known\/.*$/, '').replace(/\/+$/, ''),
  manual: () => undefined,
}
export function discoveryUrl(c: OAuthConfig): string | undefined {
  const issuer = ISSUER[c.server](c)
  return issuer && `${issuer}/.well-known/openid-configuration`
}

/** The server's addresses, and whether it takes the client's secret only in a Basic header. */
export interface OAuthPlaces {
  auth: string
  token: string
  basic: boolean
}
export function readDiscovery(json: unknown): OAuthPlaces {
  const d = (json ?? {}) as Record<string, unknown>
  if (typeof d.token_endpoint !== 'string') throw new Error('Сервер входа не назвал адрес токена (token_endpoint)')
  const ways = Array.isArray(d.token_endpoint_auth_methods_supported) ? d.token_endpoint_auth_methods_supported : []
  return { auth: typeof d.authorization_endpoint === 'string' ? d.authorization_endpoint : '', token: d.token_endpoint, basic: ways.includes('client_secret_basic') && !ways.includes('client_secret_post') }
}

/** What a token is asked with: a sign-in's code, the refresh token, or the flow's own fields. */
export type OAuthGrant = { by: 'code'; code: string; verifier: string } | { by: 'refresh'; refresh: string } | { by: 'password' } | { by: 'client' }
type GrantFields<K extends OAuthGrant['by']> = (c: OAuthConfig, g: Extract<OAuthGrant, { by: K }>) => Record<string, string>
const GRANTS: { [K in OAuthGrant['by']]: GrantFields<K> } = {
  code: (c, g) => ({ grant_type: 'authorization_code', code: g.code, code_verifier: g.verifier, redirect_uri: c.redirect || DEFAULT_REDIRECT }),
  refresh: (_c, g) => ({ grant_type: 'refresh_token', refresh_token: g.refresh }),
  password: (c) => ({ grant_type: 'password', username: c.user, password: c.password, ...(c.scope ? { scope: c.scope } : {}) }),
  client: (c) => ({ grant_type: 'client_credentials', ...(c.scope ? { scope: c.scope } : {}) }),
}
/** The token request: its form and headers. */
export function tokenRequest(c: OAuthConfig, g: OAuthGrant, basic: boolean): { body: string; headers: Record<string, string> } {
  const fields = (GRANTS[g.by] as (c: OAuthConfig, g: OAuthGrant) => Record<string, string>)(c, g)
  const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }
  if (basic && c.clientSecret) headers.Authorization = `Basic ${btoa(`${encodeURIComponent(c.clientId)}:${encodeURIComponent(c.clientSecret)}`)}`
  else Object.assign(fields, { client_id: c.clientId }, c.clientSecret ? { client_secret: c.clientSecret } : {})
  return { body: new URLSearchParams(fields).toString(), headers }
}

/** The sign-in page's address (the code flow with PKCE). */
export function authorizeUrl(c: OAuthConfig, place: string, state: string, challenge: string): string {
  if (!/^https?:\/\//i.test(place)) throw new Error('Сервер входа не назвал адрес страницы входа')
  const u = new URL(place)
  const q = { response_type: 'code', client_id: c.clientId, redirect_uri: c.redirect || DEFAULT_REDIRECT, state, code_challenge: challenge, code_challenge_method: 'S256', ...(c.scope ? { scope: c.scope } : {}) }
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v)
  return u.href
}
/** A navigation of the sign-in window: the way back with the code or a refusal; undefined — still signing in. */
export function readCallback(url: string, redirect: string, state: string): { code: string } | { error: string } | undefined {
  let u: URL
  let back: URL
  try {
    u = new URL(url)
    back = new URL(redirect || DEFAULT_REDIRECT)
  } catch {
    return undefined
  }
  const code = u.searchParams.get('code')
  const error = u.searchParams.get('error')
  if (u.protocol !== back.protocol || u.host !== back.host || u.pathname !== back.pathname || (!code && !error)) return undefined
  if (u.searchParams.get('state') !== state) return { error: 'Ответ входа не от этого запроса (state не совпал)' }
  return code ? { code } : { error: u.searchParams.get('error_description') || error || 'Вход отклонён' }
}

/** What is done with a token by hand. */
export const TOKEN_ACTS = ['state', 'get', 'forget'] as const
export type TokenAct = (typeof TOKEN_ACTS)[number]

/** A token as it is kept. No `expires` — the server named no end. */
export interface OAuthToken {
  access: string
  refresh?: string
  expires?: number
  refreshUntil?: number
}
/** The token's own end (a JWT's exp), ms. */
function jwtEnd(token: string): number | undefined {
  try {
    const exp = (JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: unknown }).exp
    return typeof exp === 'number' ? exp * 1000 : undefined
  } catch {
    return undefined
  }
}
export function readToken(json: unknown, now: number): OAuthToken {
  const t = (json ?? {}) as Record<string, unknown>
  if (typeof t.access_token !== 'string' || !t.access_token) throw new Error('Сервер входа не вернул access_token')
  const secs = Number(t.expires_in)
  // (Keycloak: refresh_expires_in 0 — an offline token, no end)
  const refreshSecs = Number(t.refresh_expires_in)
  return {
    access: t.access_token,
    expires: secs > 0 ? now + secs * 1000 : jwtEnd(t.access_token),
    ...(typeof t.refresh_token === 'string' ? { refresh: t.refresh_token } : {}),
    ...(refreshSecs > 0 ? { refreshUntil: now + refreshSecs * 1000 } : {}),
  }
}
/** Renewed this long before its end. */
const AHEAD_MS = 30_000
export const tokenAlive = (t: OAuthToken, now: number): boolean => t.expires === undefined || t.expires - AHEAD_MS > now
export const canRefresh = (t: OAuthToken, now: number): boolean => !!t.refresh && (t.refreshUntil === undefined || t.refreshUntil > now)

/** Whose token it is: the environment and the settings that decide it (no secrets — a new password is the same user). */
export function tokenIdentity(c: OAuthConfig, env: string | undefined): string {
  const secret = new Set(oauthFields(c).filter((f) => f.secret).map((f) => f.key))
  return JSON.stringify([env ?? '', c.server, c.flow, ...oauthFields(c).filter((f) => !secret.has(f.key)).map((f) => c[f.key])])
}
