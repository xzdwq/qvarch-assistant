import { describe, expect, it } from 'vitest'
import { authorizeUrl, canRefresh, discoveryUrl, filledOauth, keycloakIssuer, newOauth, readCallback, readDiscovery, readToken, tokenAlive, tokenIdentity, tokenRequest, type OAuthConfig } from '../../src/shared/httpOauth'

const cfg = (p: Partial<OAuthConfig> = {}): OAuthConfig => ({ ...newOauth(), base: 'https://sso.test', realm: 'main', clientId: 'app', ...p })

describe('Keycloak / OpenID settings', () => {
  it('the issuer by an address and a realm, or by an address copied from inside', () => {
    expect(keycloakIssuer('https://sso.test/', 'main')).toBe('https://sso.test/realms/main')
    expect(keycloakIssuer('https://sso.test/auth', 'my realm')).toBe('https://sso.test/auth/realms/my%20realm')
    expect(keycloakIssuer('https://sso.test/realms/x/account?a=1', '')).toBe('https://sso.test/realms/x')
    expect(keycloakIssuer('https://sso.test/admin/x/console/#/x', 'main')).toBe('https://sso.test/realms/main')
    expect(discoveryUrl(cfg({ server: 'oidc', issuer: 'https://id.test/.well-known/openid-configuration' }))).toBe('https://id.test/.well-known/openid-configuration')
    expect(discoveryUrl(cfg({ server: 'manual' }))).toBeUndefined()
  })
  it('filled with the variables; an empty field and an unknown variable are said', () => {
    expect(filledOauth(cfg({ realm: '{{r}}' }), { r: 'x' }).realm).toBe('x')
    expect(() => filledOauth(cfg({ realm: '{{r}}' }), {})).toThrow(/Realm.*r/)
    expect(() => filledOauth(cfg({ flow: 'client' }), {})).toThrow(/Client secret/)
    expect(() => filledOauth(cfg({ clientId: ' ' }), {})).toThrow(/Client ID/)
  })
  it('the token request of each way; the secret in a header only when nothing else is taken', () => {
    const body = (r: { body: string }) => Object.fromEntries(new URLSearchParams(r.body))
    const c = cfg({ clientSecret: 's', user: 'u', password: 'p&w' })
    expect(body(tokenRequest(c, { by: 'password' }, false))).toEqual({ grant_type: 'password', username: 'u', password: 'p&w', scope: 'openid', client_id: 'app', client_secret: 's' })
    expect(body(tokenRequest(c, { by: 'code', code: 'c', verifier: 'v' }, false))).toMatchObject({ code: 'c', code_verifier: 'v', redirect_uri: 'http://localhost/callback' })
    expect(tokenRequest(c, { by: 'client' }, true).headers.Authorization).toBe(`Basic ${btoa('app:s')}`)
    expect(readDiscovery({ token_endpoint: 't', token_endpoint_auth_methods_supported: ['client_secret_basic'] }).basic).toBe(true)
    expect(() => readDiscovery({})).toThrow(/token_endpoint/)
  })
  it('the way back: only the client’s own address, its state checked', () => {
    const back = 'https://app.test/cb'
    expect(new URL(authorizeUrl(cfg({ redirect: back }), 'https://sso.test/auth?kc=1', 's', 'ch')).searchParams.get('kc')).toBe('1')
    expect(readCallback('https://sso.test/login?code=1&state=s', back, 's')).toBeUndefined()
    expect(readCallback('https://app.test/cb', back, 's')).toBeUndefined()
    expect(readCallback('https://app.test/cb?code=1&state=s', back, 's')).toEqual({ code: '1' })
    expect(readCallback('https://app.test/cb?code=1&state=z', back, 's')).toHaveProperty('error')
    expect(readCallback('https://app.test/cb?error=access_denied&state=s', back, 's')).toEqual({ error: 'access_denied' })
  })
  it('a token’s life', () => {
    const t = readToken({ access_token: 'a', expires_in: 60, refresh_token: 'r', refresh_expires_in: 0 }, 1000)
    expect(t).toEqual({ access: 'a', expires: 61_000, refresh: 'r' })
    expect([tokenAlive(t, 30_000), tokenAlive(t, 32_000), canRefresh(t, 1e12)]).toEqual([true, false, true])
    expect(readToken({ access_token: `x.${btoa('{"exp":5}')}.y` }, 0).expires).toBe(5000)
    expect(() => readToken({}, 0)).toThrow(/access_token/)
  })
  it('whose it is: another environment, realm or user — another token; a password does not matter', () => {
    const c = cfg({ flow: 'password', user: 'u', password: '1' })
    expect(tokenIdentity(c, 'a')).toBe(tokenIdentity({ ...c, password: '2' }, 'a'))
    for (const other of [tokenIdentity(c, 'b'), tokenIdentity({ ...c, user: 'v' }, 'a'), tokenIdentity({ ...c, realm: 'z' }, 'a')]) expect(other).not.toBe(tokenIdentity(c, 'a'))
  })
})
