import type { HttpMethod, HttpResponse } from './http'
import type { SOCKET_METHOD } from './httpSocket'

/** An answer's bytes: what they are, the name of the file they are saved as; the kept answers of a request. */

/** The file types a request sends and an answer brings: by the file's extension. */
export const MIME_BY_EXT: Record<string, string> = {
  json: 'application/json',
  xml: 'application/xml',
  html: 'text/html',
  csv: 'text/csv',
  txt: 'text/plain',
  pdf: 'application/pdf',
  zip: 'application/zip',
  gz: 'application/gzip',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  mp3: 'audio/mpeg',
  mp4: 'video/mp4',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}
const extOf = (mime: string): string | undefined => Object.entries(MIME_BY_EXT).find(([, m]) => m === mime)?.[0]
export const mimeOfFile = (name: string): string => MIME_BY_EXT[/\.([^.\\/]+)$/.exec(name)?.[1].toLowerCase() ?? ''] ?? 'application/octet-stream'

const headerOf = (r: Pick<HttpResponse, 'headers'>, name: string) => r.headers.find(([k]) => k.toLowerCase() === name)?.[1] ?? ''
/** The answer's type, without its parameters. */
export const answerMime = (r: Pick<HttpResponse, 'headers'>): string => headerOf(r, 'content-type').split(';')[0].trim().toLowerCase()
export const isImageAnswer = (r: Pick<HttpResponse, 'headers'>): boolean => answerMime(r).startsWith('image/')
/** Bytes that are no text (a zero byte near the start). */
export const looksBinary = (bytes: Uint8Array): boolean => bytes.subarray(0, 8192).includes(0)

/** Not allowed in a Windows file name. */
const BAD_IN_NAME = /[<>:"/\\|?*\u0000-\u001f]+/g
const decoded = (s: string): string => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}
/** The name to save an answer under: the server's own, else the address's last word, with the type's extension. */
export function answerFileName(r: Pick<HttpResponse, 'headers' | 'url'>): string {
  const said = headerOf(r, 'content-disposition')
  const named = /filename\*\s*=\s*[\w-]*'[^']*'([^;]+)/i.exec(said)?.[1] ?? /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(said)?.slice(1).find(Boolean)
  const last = r.url.replace(/[?#].*$/, '').replace(/^[a-z]+:\/\/[^/]*/i, '').split('/').filter(Boolean).at(-1)
  const name = decoded((named ?? last ?? '').trim()).replace(BAD_IN_NAME, '_').replace(/[. ]+$/, '').slice(0, 120) || 'response'
  if (named || /\.[a-z\d]{1,5}$/i.test(name)) return name
  return `${name}.${extOf(answerMime(r)) ?? 'txt'}`
}

/** A kept run of a request, as its list shows it. */
export interface HttpHistoryItem {
  id: string
  /** When, ms. */
  at: number
  method: HttpMethod | typeof SOCKET_METHOD
  url: string
  /** The environment's name. */
  env?: string
  status?: number
  time?: number
  size?: number
  error?: string
}
/** How much is kept: runs of a request, days, all of it; a bigger answer is kept by its beginning. */
export const HISTORY_LIMITS = { perRequest: 20, days: 30, totalBytes: 100 * 1024 * 1024, answerBytes: 2 * 1024 * 1024 } as const

/** A kept run's file. */
export interface HistoryFile {
  path: string
  at: number
  size: number
}
/** The files beyond the limits: the old ones, then the oldest until the rest fits. */
export function historyExtra(files: readonly HistoryFile[], now: number, limits: { days: number; totalBytes: number } = HISTORY_LIMITS): HistoryFile[] {
  const since = now - limits.days * 86_400_000
  let room = limits.totalBytes
  return [...files].sort((a, b) => b.at - a.at).filter((f) => f.at < since || (room -= f.size) < 0)
}
