import { createHash } from 'node:crypto'
import { graphqlPayload, readGraphql, saysSignIn } from '../../shared/graphql/document'
import { bringsLogin, fieldsIn, innerStep, ROOT_FIELDS_QUERY, rootStep, typeFieldsQuery, whoIn, whoQuery, type WhoStep } from '../../shared/graphql/whoAmI'
import { buildHeaders, buildUrl, kv, takesBrowserLogin, type HttpRequest, type HttpResponse, type HttpSettings } from '../../shared/http'
import { sendRequest, type SendTools } from './sendRequest'

/** Not sent: no one is signed in on the site in the built-in browser. `url` — where to sign in. */
export class NeedsSignIn extends Error {
  constructor(
    message: string,
    readonly url: string,
  ) {
    super(message)
  }
}
export interface SessionTaken {
  request: HttpRequest
  /** In whose name it goes (undefined — not in the browser's). */
  session?: { host: string; who?: string }
}
/** How long a check holds. */
const FRESH_MS = 5 * 60_000
/** The way to the person's name in a schema is this long at most: me → user → name. */
const PATH_MAX = 3

/**
 * A GraphQL request with no authorization of its own goes with the built-in browser's session, and first the server
 * is asked who that is: such servers answer 200 with empty data to a stranger, not «sign in».
 */
export class BrowserSession {
  /** Each server's own question (null — it cannot be asked). */
  private readonly paths = new Map<string, string[] | null>()
  private readonly checked = new Map<string, { at: number; who?: string }>()

  async take(r: HttpRequest, vars: Record<string, string>, settings: HttpSettings, tools: SendTools, stop: AbortSignal): Promise<SessionTaken> {
    if (r.body.mode !== 'graphql' || !takesBrowserLogin(r) || r.auth.type !== 'none' || bringsLogin(buildHeaders(r, vars, settings))) return { request: r }
    const url = buildUrl(r, vars)
    if (!URL.canParse(url)) return { request: r }
    const { origin, host } = new URL(url)
    const { query, operationName } = graphqlPayload(r.body, vars)
    const cookie = await tools.cookies(url)
    // (the sites that take a session's cookies look where the request is from)
    const ownOrigin = buildHeaders(r, vars, settings).some(([k]) => k.toLowerCase() === 'origin')
    const request: HttpRequest = cookie ? { ...r, options: { ...r.options, cookies: true }, headers: [...r.headers, ...(ownOrigin ? [] : [kv('Origin', origin)])] } : r
    // the schema is no one's data: whoever asks
    const { operations } = readGraphql(query)
    const asksSchema = (operations.length === 1 ? operations[0] : operations.find((o) => o.name === operationName))?.introspection
    if (asksSchema) return { request, ...(cookie ? { session: { host } } : {}) }

    const key = createHash('sha256').update(`${url}\n${cookie}`).digest('hex')
    const known = this.checked.get(key)
    const who = known && Date.now() - known.at < FRESH_MS ? known.who : await this.check(url, { origin, host, signed: !!cookie }, (q) => sendRequest(asking(request, q), vars, settings, { ...tools, hold: () => '' }, stop))
    if (!known || who !== known.who || Date.now() - known.at >= FRESH_MS) this.checked.set(key, { at: Date.now(), ...(who !== undefined ? { who } : {}) })
    return { request, ...(cookie ? { session: { host, ...(who ? { who } : {}) } } : {}) }
  }

  /** The person's name ('' — hidden, undefined — the server does not say); no one signed in — thrown. */
  private async check(url: string, at: { origin: string; host: string; signed: boolean }, ask: (query: string) => Promise<HttpResponse>): Promise<string | undefined> {
    const asked = async (query: string): Promise<string> => {
      const got = await ask(query)
      // (a page of another site in answer: sent off to sign in)
      if (saysSignIn(got.status, got.body) || (URL.canParse(got.url) && new URL(got.url).origin !== at.origin)) throw this.stranger(at)
      return got.body
    }
    const path = this.paths.has(url) ? this.paths.get(url) : await this.findPath(asked)
    // (undefined — no answer of a GraphQL server: asked again the next time)
    if (path !== undefined) this.paths.set(url, path)
    if (!path) return undefined
    const who = whoIn(await asked(whoQuery(path)), path)
    if (who === null) throw this.stranger(at)
    return who
  }
  private stranger({ origin, host, signed }: { origin: string; host: string; signed: boolean }): NeedsSignIn {
    const why = signed ? `вход на ${host} во встроенном браузере закончился` : `во встроенном браузере нет входа на ${host}`
    return new NeedsSignIn(`Запрос не отправлен: авторизация не задана, а ${why}. Войдите там, задайте авторизацию или отправьте без входа`, origin)
  }
  /** The way to the person's name in this server's schema, step by step (null — it has none, or is closed). */
  private async findPath(asked: (query: string) => Promise<string>): Promise<string[] | null | undefined> {
    const path: string[] = []
    const root = await asked(ROOT_FIELDS_QUERY)
    if (!root.trimStart().startsWith('{')) return undefined
    let step: WhoStep | undefined = rootStep(fieldsIn(root) ?? [])
    while (step) {
      path.push(step.field)
      if (!step.into) return path
      if (path.length >= PATH_MAX) return null
      step = innerStep(fieldsIn(await asked(typeFieldsQuery(step.into))) ?? [])
    }
    return null
  }
}
/** The same request with a question of its own: its address and headers, the way it is sent. */
const asking = (r: HttpRequest, query: string): HttpRequest => ({ ...r, body: { ...r.body, text: query, variables: '', operation: undefined } })
