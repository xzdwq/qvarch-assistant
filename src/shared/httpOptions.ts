/**
 * How a request is sent: the time to wait, redirects, the server's certificate, a client certificate, the built-in
 * browser's cookies. Set on a request or a folder; what is not set comes from the folder above, then from the default.
 */

/** A client certificate: one file (.pfx / .p12), or the certificate and its key (.pem); `none` — not sent here. */
export const CERT_KINDS = ['none', 'pfx', 'pem'] as const
export type CertKind = (typeof CERT_KINDS)[number]
export interface HttpCert {
  kind: CertKind
  /** The .pfx file, or the .pem certificate. */
  file: string
  /** The .pem key. */
  key: string
  /** The password of the .pfx or of the key (kept encrypted). */
  pass: string
}
export const newCert = (kind: CertKind = 'pfx'): HttpCert => ({ kind, file: '', key: '', pass: '' })
export const CERT_LABEL: Record<CertKind, string> = { none: 'Нет', pfx: 'PFX / P12', pem: 'PEM и ключ' }

export interface HttpOptions {
  timeoutSec?: number
  /** An answer that comes as messages (SSE, WebSocket) is listened to so long, till so many messages. */
  streamSec?: number
  streamMax?: number
  /** Redirects are followed; false — the 3xx answer itself is shown. */
  redirects?: boolean
  /** The server's certificate is checked. */
  verify?: boolean
  /** The built-in browser's cookies of the address are sent. */
  cookies?: boolean
  cert?: HttpCert
}
/** The yes / no options: their words and what they are when nobody sets them. */
export const HTTP_SWITCHES = {
  redirects: { label: 'Идти по редиректам', byDefault: true, hint: 'Нет — показать сам ответ 3xx' },
  verify: { label: 'Проверять сертификат сервера', byDefault: true, hint: 'Нет — для стендов с самоподписанным сертификатом' },
  cookies: { label: 'Куки встроенного браузера', byDefault: false, hint: 'Отправить куки, с которыми этот адрес открыт в разделе «Браузер»' },
} as const
export type HttpSwitch = keyof typeof HTTP_SWITCHES
export const HTTP_SWITCH_IDS = Object.keys(HTTP_SWITCHES) as HttpSwitch[]

interface Limits {
  min: number
  max: number
}
/** A number within the limits (not a number — undefined: not set). */
const within = (v: unknown, { min, max }: Limits): number | undefined => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.max(min, Math.min(max, n)) : undefined
}
export const TIMEOUT_LIMITS = { min: 1, max: 600 } as const
/** Seconds to wait. */
export const timeoutOf = (v: unknown): number | undefined => within(v, TIMEOUT_LIMITS)
/** How long a stream is listened to, till how many messages. */
export const STREAM_LIMITS = { streamSec: { min: 1, max: 3600 }, streamMax: { min: 1, max: 100_000 } } as const
export type StreamLimit = keyof typeof STREAM_LIMITS
export const STREAM_LIMIT_IDS = Object.keys(STREAM_LIMITS) as StreamLimit[]
export const STREAM_LIMIT_LABEL: Record<StreamLimit, string> = { streamSec: 'Слушать поток, с', streamMax: 'Сообщений из потока' }
export const streamLimitOf = (k: StreamLimit, v: unknown): number | undefined => {
  const n = within(v, STREAM_LIMITS[k])
  return n && Math.round(n)
}
/** A WebSocket no one watches is listened to so long when it is not said (servers do not close it themselves). */
export const UNWATCHED_SOCKET_SEC = 10

/** Who may set options: the outermost folder first, the request last. */
interface HasOptions {
  options?: HttpOptions
}
/** The options in effect: the nearest one that sets each. */
export function resolvedOptions(chain: readonly HasOptions[]): HttpOptions {
  const out: HttpOptions = {}
  for (const { options } of chain) {
    if (!options) continue
    for (const [k, v] of Object.entries(options)) if (v !== undefined && v !== '') Object.assign(out, { [k]: v })
  }
  return out
}
/** A node's own options changed (undefined — taken away); a node with none of its own holds no options. */
export function withOptions(own: HttpOptions | undefined, o: Partial<HttpOptions>): HttpOptions | undefined {
  const next = Object.fromEntries(Object.entries({ ...own, ...o }).filter(([, v]) => v !== undefined))
  return Object.keys(next).length ? next : undefined
}
/** How many options a node sets itself. */
export const optionsCount = (o: HttpOptions | undefined): number => Object.values(o ?? {}).filter((v) => v !== undefined && v !== '').length
