import type { WebContents } from 'electron'
import { askFrame, framesOf } from './apiDocs/watch'

/** A fetch with the site's cookies (as the page). */
type Fetch = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<Response>
/** `docs` — the page offers several: each by its address. */
export type SwaggerFound = { url: string; text: string; docs?: Array<{ title: string; url: string }> } | { error: string; tried: string[] }

/** A text that is an OpenAPI / Swagger description (JSON or YAML). */
const looksLikeSpec = (s: string) => /"(openapi|swagger)"\s*:\s*"/.test(s.slice(0, 4000)) || /^\s*(openapi|swagger)\s*:/m.test(s.slice(0, 4000))
/** The usual places of a description on a server (Spring, NestJS, FastAPI, ASP.NET, Go…), from the root. */
const ROOT_PLACES = ['/v3/api-docs', '/v2/api-docs', '/openapi.json', '/swagger.json', '/swagger/v1/swagger.json', '/api-json', '/api-docs', '/api-docs.json', '/api/swagger.json', '/api/openapi.json', '/api/v1/swagger.json', '/api/v1/openapi.json', '/api/v3/api-docs', '/swagger/doc.json', '/docs/openapi.json', '/openapi.yaml', '/swagger.yaml', '/api/swagger/v1/swagger.json']
/** The places near a page's own path (a Swagger UI under /docs names its description beside it). */
const nearPlaces = (path: string) => (path && path !== '/' ? [`${path}-json`, `${path}/swagger.json`, `${path}/openapi.json`, `${path}/v3/api-docs`, `${path.replace(/\/[^/]*$/, '')}/swagger.json`] : [])

/**
 * The site's Swagger / OpenAPI description: what the page itself shows (Swagger UI, Scalar, Redoc), else the usual
 * places on its server. Fetched with the site's cookies (as the page).
 */
export async function findSwagger(wc: WebContents, fetch: Fetch, want?: string): Promise<SwaggerFound> {
  const page = wc.getURL()
  let origin: string
  try {
    origin = new URL(page).origin
  } catch {
    return { error: 'Откройте сайт во вкладке', tried: [] }
  }
  if (!/^https?:/.test(origin)) return { error: 'Откройте сайт во вкладке', tried: [] }
  const tried: string[] = []
  const get = async (url: string): Promise<string | undefined> => {
    tried.push(url)
    try {
      const ctl = new AbortController()
      const timer = setTimeout(() => ctl.abort(), 7000)
      const r = await fetch(url, { signal: ctl.signal, headers: { accept: 'application/json, application/yaml, text/yaml, */*' } })
      clearTimeout(timer)
      if (!r.ok) return undefined
      const text = await r.text()
      return text.length > 30 * 1024 * 1024 ? undefined : text
    } catch {
      return undefined
    }
  }
  /** A place's text when it is a description. */
  const spec = async (u: string) => {
    const text = await get(u)
    return text && looksLikeSpec(text) ? { url: u, text } : undefined
  }
  // one of the page's descriptions asked for by its address
  if (want) return (await spec(want)) ?? { error: 'Описание по этому адресу не открылось', tried }
  // 1. the page and every frame in it (a viewer is often inside an iframe): what it shows, then what it has loaded
  const looks = (await Promise.all(framesOf(wc).map((f) => askFrame(f, false)))).filter((l) => !!l)
  for (const l of [...looks.filter((x) => x.viewer), ...looks.filter((x) => !x.viewer)]) {
    const at = (u: string) => (URL.canParse(u, l.here) ? new URL(u, l.here).href : undefined)
    const named = l.docs.flatMap((d) => (d.url && at(d.url) ? [{ title: d.title || d.url, url: at(d.url)! }] : []))
    const docs = named.length > 1 ? { docs: [...new Map(named.map((d) => [d.url, d])).values()] } : {}
    for (const d of l.docs) {
      const url = d.url && at(d.url)
      if (d.spec && looksLikeSpec(d.spec)) return { url: url || l.here, text: d.spec, ...docs }
      const hit = url && (await spec(url))
      if (hit) return { ...hit, ...docs }
    }
    for (const u of l.loaded) {
      const hit = await spec(u)
      if (hit) return { ...hit, ...docs }
    }
  }
  const scripts = looks.flatMap((l) => l.scripts.map((src) => ({ src, base: l.here })))
  // a swagger-initializer.js names it
  for (const s of scripts.slice(0, 4)) {
    const js = await get(s.src)
    const m = js?.match(/url\s*:\s*["'`]([^"'`]+)["'`]/)
    if (m) {
      const hit = await spec(new URL(m[1], s.base).href)
      if (hit) return hit
    }
  }
  // 2. the usual places: near the page, then from the root
  const path = new URL(page).pathname.replace(/\/+$/, '')
  for (const p of [...new Set([...nearPlaces(path), ...ROOT_PLACES])]) {
    const hit = await spec(origin + p)
    if (hit) return hit
  }
  // Springfox: the list of its groups
  const res = await get(`${origin}/swagger-resources`)
  if (res) {
    try {
      const first = (JSON.parse(res) as Array<{ url?: string; location?: string }>)[0]
      const hit = await spec(new URL(first?.url ?? first?.location ?? '', origin).href)
      if (hit) return hit
    } catch {
      // not that
    }
  }
  return { error: 'Swagger / OpenAPI не найден', tried }
}
