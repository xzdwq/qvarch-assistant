import { Agent, fetch as tlsFetch } from 'undici'
import { looksBinary } from '../../shared/httpAnswer'
import { BODILESS_METHODS, BODY_MODES, buildHeaders, buildUrl, DEFAULT_HTTP_SETTINGS, type HttpRequest, type HttpResponse, type HttpSettings } from '../../shared/http'
import { isEventStream } from '../../shared/httpFeed'
import { timeoutOf } from '../../shared/httpOptions'
import { httpUrlOf, isSocketUrl } from '../../shared/httpSocket'
import { bodyText, reasonOf } from './answerText'
import { openBodyFiles } from './bodyFiles'
import { readEventStream } from './eventStream'
import { listenLimits, RunFeed } from './runFeed'
import { openSocket } from './socket'
import { tlsOf } from './tlsFiles'

/** What the sending needs of the app. */
export interface SendTools {
  /** The built-in browser's cookies for an address, as a Cookie header. */
  cookies: (url: string) => Promise<string>
  /** An answer's bytes held to be saved later: their id. */
  hold: (bytes: Buffer) => string
}

/** A request (with all its folders give it) sent: its answer; no answer, stopped, too long — thrown in words. */
export async function sendRequest(r: HttpRequest, vars: Record<string, string>, settings: HttpSettings, tools: SendTools, stop?: AbortSignal, feed = new RunFeed()): Promise<HttpResponse> {
  if (stop?.aborted) throw new Error('Прервано')
  const options = r.options ?? {}
  const url = buildUrl(r, vars)
  const socket = isSocketUrl(url)
  if (!socket && !/^https?:\/\//i.test(url)) throw new Error(`Адрес должен начинаться с http:// или https:// (WebSocket — ws:// или wss://) — «${url || 'пусто'}»`)
  const headers = buildHeaders(socket ? { ...r, body: { ...r.body, mode: 'none' } } : r, vars, settings)
  if (options.cookies && !headers.some(([k]) => k.toLowerCase() === 'cookie')) {
    const cookie = await tools.cookies(httpUrlOf(url))
    if (cookie) headers.push(['Cookie', cookie])
    // (a page's socket always says where it is from: servers that go by cookies look at it)
    if (cookie && socket && !headers.some(([k]) => k.toLowerCase() === 'origin')) headers.push(['Origin', new URL(httpUrlOf(url)).origin])
  }
  const limitSec = timeoutOf(options.timeoutSec) ?? timeoutOf(settings.timeoutSec) ?? DEFAULT_HTTP_SETTINGS.timeoutSec
  if (socket) return openSocket({ url, headers, vars, limitSec, request: r, tls: tlsOf(options, vars), redirects: options.redirects !== false, listen: listenLimits('ws', options, limitSec, feed.endless) }, tools, feed, stop)
  let body: string | FormData | Blob | Uint8Array<ArrayBuffer> | undefined
  const typeAt = () => headers.findIndex(([k]) => k.toLowerCase() === 'content-type')
  const mode = BODY_MODES[r.body.mode]
  if (mode.method && BODILESS_METHODS.has(r.method)) throw new Error(`${mode.label} отправляется методом ${mode.method}: у ${r.method} нет тела`)
  if (!BODILESS_METHODS.has(r.method)) {
    body = mode.encode(r.body, vars, await openBodyFiles(mode.files?.(r.body, vars) ?? []))
    // fetch sets the multipart boundary itself
    if (mode.ownContentType) while (typeAt() >= 0) headers.splice(typeAt(), 1)
  }
  const tls = tlsOf(options, vars)
  const agent = tls && new Agent({ connect: tls })
  if (agent && body instanceof FormData) {
    // (the library knows only its own forms: this one goes as bytes, with its boundary)
    const packed = new Response(body)
    headers.push(['Content-Type', packed.headers.get('content-type')!])
    body = new Uint8Array(await packed.arrayBuffer())
  }
  const t0 = performance.now()
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), limitSec * 1000)
  const onStop = () => ctl.abort()
  stop?.addEventListener('abort', onStop)
  try {
    const init = { method: r.method, headers, body, signal: ctl.signal, redirect: options.redirects === false ? ('manual' as const) : ('follow' as const) }
    const res = agent ? ((await tlsFetch(url, { ...init, dispatcher: agent } as Parameters<typeof tlsFetch>[1])) as unknown as Response) : await fetch(url, init)
    const head = { status: res.status, statusText: res.statusText, headers: [...res.headers.entries()], url: res.url || url }
    const time = () => Math.round(performance.now() - t0)
    if (res.body && isEventStream(res.headers.get('content-type'))) {
      // (it has answered: how long it goes on is a limit of its own)
      clearTimeout(timer)
      const got = await readEventStream(res.body, head, feed, listenLimits('sse', options, limitSec, feed.endless), ctl.signal)
      return { ...head, body: bodyText(got.bytes, got.size), time: time(), size: got.size, raw: tools.hold(got.bytes), feed: got.feed }
    }
    const bytes = Buffer.from(await res.arrayBuffer())
    return { ...head, body: bodyText(bytes, bytes.length), time: time(), size: bytes.length, raw: tools.hold(bytes), ...(looksBinary(bytes) ? { binary: true } : {}) }
  } catch (e) {
    throw new Error(stop?.aborted ? 'Прервано' : ctl.signal.aborted ? `Нет ответа за ${limitSec} с` : `Не удалось выполнить запрос: ${reasonOf(e)}`)
  } finally {
    clearTimeout(timer)
    stop?.removeEventListener('abort', onStop)
    void agent?.close().catch(() => undefined)
  }
}
