import { createHash, randomBytes } from 'node:crypto'
import { safeStorage } from 'electron'
import { existsSync } from 'node:fs'
import { readJsonFile, writeJsonAtomic } from '../fsAtomic'
import { authorizeUrl, canRefresh, discoveryUrl, filledOauth, readDiscovery, readToken, tokenAlive, tokenIdentity, tokenRequest, type OAuthConfig, type OAuthGrant, type OAuthPlaces, type OAuthToken } from '../../shared/httpOauth'

/** The sign-in page shown to the person until it leads back to `redirect`: the code (rejects — closed, refused). */
export type SignIn = (page: string, redirect: string, state: string, signal?: AbortSignal) => Promise<string>
/** Whose token is asked for: the settings, the variables they are filled with, the environment. */
export interface TokenAsk {
  oauth: OAuthConfig
  vars: Record<string, string>
  env?: string
}

/** The server refused (its answer read) — unlike a network failure, asking the same again is of no use. */
class Refused extends Error {}
const TIMEOUT_MS = 30_000
const b64url = (b: Buffer) => b.toString('base64url')

/**
 * The OAuth tokens of the HTTP section: got when a request needs one, kept encrypted (data/http-tokens.json, apart
 * from the collection), renewed before their end. One asking at a time for the same token: the others wait for it.
 */
export class HttpTokens {
  private tokens?: Record<string, OAuthToken>
  private readonly asking = new Map<string, Promise<OAuthToken>>()
  private readonly places = new Map<string, OAuthPlaces>()

  constructor(
    private readonly file: string,
    private readonly signIn: SignIn,
  ) {}

  /** The token to send; `ask` — the person is here: the sign-in page may be shown. */
  async get(a: TokenAsk, ask: boolean, signal?: AbortSignal): Promise<string> {
    const c = filledOauth(a.oauth, a.vars)
    const key = this.key(c, a.env)
    const kept = this.load()[key]
    if (kept && tokenAlive(kept, Date.now())) return kept.access
    let going = this.asking.get(key)
    if (!going) {
      going = this.renew(c, kept, ask, signal)
        .then((t) => (this.put(key, t), t))
        .finally(() => this.asking.delete(key))
      this.asking.set(key, going)
    }
    return (await going).access
  }

  /** The token kept: until when it is good (undefined — none; no end — 0). */
  state(a: TokenAsk): { expires: number } | undefined {
    try {
      const t = this.load()[this.key(filledOauth(a.oauth, a.vars), a.env)]
      return t && (tokenAlive(t, Date.now()) || canRefresh(t, Date.now())) ? { expires: t.expires ?? 0 } : undefined
    } catch {
      // (not filled in yet)
      return undefined
    }
  }
  forget(a: TokenAsk): void {
    this.put(this.key(filledOauth(a.oauth, a.vars), a.env), undefined)
  }

  private async renew(c: OAuthConfig, kept: OAuthToken | undefined, ask: boolean, signal?: AbortSignal): Promise<OAuthToken> {
    if (kept && canRefresh(kept, Date.now())) {
      try {
        const t = await this.request(c, { by: 'refresh', refresh: kept.refresh! }, signal)
        // (a server that gives no new refresh token: the old one goes on)
        return t.refresh ? t : { ...t, refresh: kept.refresh, refreshUntil: kept.refreshUntil }
      } catch (e) {
        // refused (the session ended) — got anew; the network failed — told, the refresh token stays
        if (!(e instanceof Refused)) throw e
      }
    }
    if (c.flow !== 'browser') return this.request(c, { by: c.flow }, signal)
    if (!ask) throw new Error('Нужен вход: откройте вкладку «Авторизация» и нажмите «Получить токен»')
    const { auth } = await this.placesOf(c, signal)
    const verifier = b64url(randomBytes(48))
    const state = b64url(randomBytes(16))
    const page = authorizeUrl(c, auth, state, b64url(createHash('sha256').update(verifier).digest()))
    const code = await this.signIn(page, c.redirect, state, signal)
    return this.request(c, { by: 'code', code, verifier }, signal)
  }

  private async request(c: OAuthConfig, g: OAuthGrant, signal?: AbortSignal): Promise<OAuthToken> {
    const { token, basic } = await this.placesOf(c, signal)
    const at = Date.now()
    const { status, json } = await this.call(token, { method: 'POST', ...tokenRequest(c, g, basic) }, signal)
    if (status >= 200 && status < 300) return readToken(json, at)
    const said = (json ?? {}) as { error?: string; error_description?: string }
    const text = `Токен не получен: ${said.error_description || said.error || 'ошибка сервера входа'} (${status})`
    // (a 5xx is the server's trouble, not a refusal)
    throw status >= 400 && status < 500 && status !== 429 ? new Refused(text) : new Error(text)
  }

  private async placesOf(c: OAuthConfig, signal?: AbortSignal): Promise<OAuthPlaces> {
    const url = discoveryUrl(c)
    if (!url) return { auth: c.authUrl, token: c.tokenUrl, basic: false }
    const known = this.places.get(url)
    if (known) return known
    const { status, json } = await this.call(url, {}, signal)
    if (status !== 200) throw new Error(`Сервер входа не описал себя (${status}): ${url}`)
    const places = readDiscovery(json)
    this.places.set(url, places)
    return places
  }

  private async call(url: string, init: RequestInit, signal?: AbortSignal): Promise<{ status: number; json: unknown }> {
    if (!/^https?:\/\//i.test(url)) throw new Error(`Адрес сервера входа должен начинаться с http:// или https:// — «${url}»`)
    try {
      const limit = AbortSignal.timeout(TIMEOUT_MS)
      const res = await fetch(url, { ...init, signal: signal ? AbortSignal.any([signal, limit]) : limit })
      const text = await res.text()
      let json: unknown
      try {
        json = JSON.parse(text)
      } catch {
        // not JSON: the status tells
      }
      return { status: res.status, json }
    } catch (e) {
      if (signal?.aborted) throw new Error('Прервано')
      const cause = e instanceof Error && e.cause instanceof Error ? e.cause.message : ''
      throw new Error(`Сервер входа не ответил: ${cause || (e instanceof Error ? e.message : String(e))}`)
    }
  }

  private key(c: OAuthConfig, env: string | undefined): string {
    return createHash('sha256').update(tokenIdentity(c, env)).digest('hex')
  }
  private load(): Record<string, OAuthToken> {
    if (this.tokens) return this.tokens
    this.tokens = {}
    const enc = existsSync(this.file) ? readJsonFile<{ enc?: string }>(this.file)?.enc : undefined
    try {
      if (enc) this.tokens = JSON.parse(safeStorage.decryptString(Buffer.from(enc, 'base64'))) as Record<string, OAuthToken>
    } catch {
      // not readable here (another Windows user): got anew
    }
    return this.tokens
  }
  private put(key: string, t: OAuthToken | undefined): void {
    const all = this.load()
    if (t) all[key] = t
    else delete all[key]
    // (the ones past any use go)
    for (const [k, x] of Object.entries(all)) if (!tokenAlive(x, Date.now()) && !canRefresh(x, Date.now())) delete all[k]
    // no encryption here — kept in memory only
    if (safeStorage.isEncryptionAvailable()) writeJsonAtomic(this.file, { enc: safeStorage.encryptString(JSON.stringify(all)).toString('base64') })
  }
}
