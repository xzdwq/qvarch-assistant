import type { IncomingMessage } from 'node:http'
import WebSocket from 'ws'
import type { HttpRequest, HttpResponse } from '../../shared/http'
import { looksBinary } from '../../shared/httpAnswer'
import { feedBody, feedText, type NewFeedMessage } from '../../shared/httpFeed'
import { autoMessages, protocolList, socketText } from '../../shared/httpSocket'
import { bodyText, reasonOf } from './answerText'
import { Gathering, type ListenLimits, type RunFeed } from './runFeed'
import type { SendTools } from './sendRequest'
import type { TlsOptions } from './tlsFiles'

export interface SocketCall {
  url: string
  headers: Array<[string, string]>
  request: HttpRequest
  vars: Record<string, string>
  /** Seconds to wait for the connection. */
  limitSec: number
  tls?: TlsOptions
  redirects: boolean
  listen: ListenLimits
}
/** The handshake's own headers: the library sets them (a request copied from a browser brings its old ones). */
const HANDSHAKE = new Set(['connection', 'upgrade', 'sec-websocket-key', 'sec-websocket-version', 'sec-websocket-extensions', 'sec-websocket-protocol'])
/** The server has this long to answer our goodbye. */
const GOODBYE_MS = 1000
/** Of a binary message so many bytes are shown. */
const HEX_BYTES = 64
/** The codes of a usual end (1005 — closed with no code). */
const USUAL = new Set([1000, 1001, 1005])
const BROKEN = 1006

const headersOf = (r: IncomingMessage): Array<[string, string]> => r.rawHeaders.flatMap((k, i) => (i % 2 ? [] : [[k.toLowerCase(), r.rawHeaders[i + 1]] as [string, string]]))
/** Headers as Node takes them: a name twice — a list. */
function headerMap(list: Array<[string, string]>): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {}
  for (const [k, v] of list) if (!HANDSHAKE.has(k.toLowerCase())) out[k] = k in out ? [out[k], v].flat() : v
  return out
}
function received(data: WebSocket.RawData, isBinary: boolean): NewFeedMessage {
  const bytes = Buffer.isBuffer(data) ? data : Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data)
  const said = isBinary ? { text: bytes.subarray(0, HEX_BYTES).toString('hex').replace(/(..)(?=.)/g, '$1 '), binary: true, ...(bytes.length > HEX_BYTES ? { cut: true } : {}) } : feedText(bytes.toString('utf8'))
  return { at: Date.now(), dir: 'in', size: bytes.length, ...said }
}

/**
 * A WebSocket opened, its first messages sent, then listened to till the server closes it, the person stops it, a
 * limit. A server that refuses the connection — its answer as any other; no connection at all — thrown in words.
 */
export function openSocket(call: SocketCall, tools: SendTools, feed: RunFeed, stop?: AbortSignal): Promise<HttpResponse> {
  const t0 = performance.now()
  const time = () => Math.round(performance.now() - t0)
  // (a name of the subprotocol set by hand among the headers is as good)
  const protocols = [...protocolList(call.request.socket?.protocols ?? ''), ...call.headers.filter(([k]) => k.toLowerCase() === 'sec-websocket-protocol').flatMap(([, v]) => protocolList(v))]
  return new Promise<HttpResponse>((resolve, reject) => {
    let ws: WebSocket
    let late = false
    const fail = (e: unknown) => {
      done()
      reject(new Error(stop?.aborted ? 'Прервано' : late ? `Нет ответа за ${call.limitSec} с` : `Соединение не открыто: ${reasonOf(e)}`))
    }
    const timer = setTimeout(() => ((late = true), ws.terminate()), call.limitSec * 1000)
    const onStop = () => ws.terminate()
    const done = () => {
      clearTimeout(timer)
      stop?.removeEventListener('abort', onStop)
    }
    try {
      ws = new WebSocket(call.url.replace(/#.*$/, ''), [...new Set(protocols)], { ...call.tls, headers: headerMap(call.headers), followRedirects: call.redirects })
    } catch (e) {
      return fail(e)
    }
    stop?.addEventListener('abort', onStop)

    let answer: IncomingMessage | undefined
    let gathering: Gathering | undefined
    let broke: unknown
    const send = (text: string) => {
      const filled = socketText(text, call.vars)
      ws.send(filled)
      gathering!.add({ at: Date.now(), dir: 'out', size: Buffer.byteLength(filled), ...feedText(filled) })
    }
    const goodbye = () => {
      if (ws.readyState === WebSocket.OPEN) ws.close(1000)
      setTimeout(() => ws.terminate(), GOODBYE_MS).unref()
    }
    ws.on('upgrade', (r) => (answer = r))
    ws.on('open', () => {
      clearTimeout(timer)
      gathering = new Gathering({ ...headOf(answer!, ws.url), kind: 'ws', at: Date.now() }, feed, call.listen, goodbye)
      gathering.start(send)
      for (const m of autoMessages(call.request)) send(m)
    })
    ws.on('message', (data, isBinary) => gathering?.add(received(data, isBinary)))
    ws.on('error', (e) => {
      broke = e
      if (!gathering) fail(e)
    })
    ws.on('unexpected-response', (req, res) => {
      const chunks: Buffer[] = []
      res.on('data', (c: Buffer) => chunks.push(c))
      res.on('error', fail)
      res.on('end', () => {
        done()
        req.destroy()
        const bytes = Buffer.concat(chunks)
        resolve({ ...headOf(res, ws.url), body: bodyText(bytes, bytes.length), time: time(), size: bytes.length, raw: tools.hold(bytes), ...(looksBinary(bytes) ? { binary: true } : {}) })
      })
    })
    ws.on('close', (code, reason) => {
      if (!gathering) return fail(broke ?? 'закрыто')
      done()
      const said = `код ${code}${reason.length ? ` ${reason.toString('utf8')}` : ''}`
      if (code === BROKEN) gathering.end('error', broke ? reasonOf(broke) : undefined)
      else gathering.end('server', USUAL.has(code) && !reason.length ? undefined : said)
      const got = gathering.close()
      if (stop?.aborted) return reject(new Error('Прервано'))
      const bytes = Buffer.from(feedBody(got))
      resolve({ ...headOf(answer!, ws.url), body: bodyText(bytes, bytes.length), time: time(), size: got.messages.reduce((n, m) => n + (m.dir === 'in' ? m.size : 0), 0), raw: tools.hold(bytes), feed: got })
    })
  })
}
const headOf = (r: IncomingMessage, url: string) => ({ status: r.statusCode ?? 0, statusText: r.statusMessage ?? '', headers: headersOf(r), url })
