import { graphqlOfJson } from '../../../shared/graphql/document'
import type { HttpFeed } from '../../../shared/httpFeed'
import { interpolate, interpolateJson, type Values } from '../../domain/values'

/**
 * The request block's text — the .http format of JetBrains / VS Code REST Client: `METHOD URL`, the query laid out
 * under it, headers, a blank line, the body — and its answer as the note's context keeps it.
 */
export interface HttpText {
  method: string
  url: string
  headers: Array<[string, string]>
  body: string
}
/** The word in the method's place that makes the request a GraphQL one (JetBrains' format): sent by POST. */
export const GRAPHQL = 'GRAPHQL'
const METHODS = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|QUERY|GRAPHQL)\s+/i
/** The lines the request line and the query laid out under it take (`after` — the first one past them). */
function addressLines(lines: readonly string[]): { first: number; after: number } {
  let first = 0
  while (first < lines.length && (!lines[first].trim() || /^\s*(#|\/\/)/.test(lines[first]))) first++
  let after = first + 1
  // (a parameter a line: indented `?a=1` / `&b=2`)
  while (after < lines.length && /^\s+[?&]/.test(lines[after])) after++
  return { first, after }
}
/** Where the address stands in the text (its line whole, its query's lines). */
export function addressRange(text: string): { from: number; to: number } {
  const lines = text.split('\n')
  const { first, after } = addressLines(lines)
  const from = lines.slice(0, first).reduce((n, l) => n + l.length + 1, 0)
  return { from: Math.min(from, text.length), to: Math.min(from + lines.slice(first, after).join('\n').length, text.length) }
}
/** The text's head (the comments, the address, the headers) and what is under its blank line. */
export function splitHttpText(text: string): { head: string; body: string } {
  const lines = text.replace(/\r/g, '').split('\n')
  let end = addressLines(lines).after
  while (end < lines.length && lines[end].trim()) end++
  return { head: lines.slice(0, end).join('\n'), body: lines.slice(end + 1).join('\n') }
}
/** Back into one text: no blank lines in the head — the first one is its end. */
function joinHttpText(head: string, body: string): string {
  const top = head.split('\n').filter((l) => l.trim()).join('\n')
  return body.trim() ? `${top}\n\n${body}` : top
}
export interface GraphqlParts {
  text: string
  variables: string
}
/** Where the variables start: a JSON object on a line of its own after a blank one (no GraphQL starts so). */
const VARIABLES = /(?:^|\n[ \t]*\n)(?=\{\s*["}{])/
/** A GraphQL request's body: the document, a blank line, the variables. */
export function splitGraphql(body: string): GraphqlParts {
  const m = VARIABLES.exec(body)
  return m ? { text: body.slice(0, m.index), variables: body.slice(m.index + m[0].length).trimEnd() } : { text: body.trimEnd(), variables: '' }
}
export const joinGraphql = (head: string, { text, variables }: GraphqlParts): string => joinHttpText(head, [text.trimEnd(), variables.trim()].filter(Boolean).join('\n\n'))
export const isGraphqlText = (text: string): boolean => parseHttpText(text).method === GRAPHQL
/** The same request the other way: a GraphQL one as a plain POST with its JSON, and back (what is typed is not lost). */
export function asGraphql(text: string, on: boolean): string {
  if (isGraphqlText(text) === on) return text
  const { head, body } = splitHttpText(text)
  const lines = head.split('\n')
  const at = Math.min(addressLines(lines).first, lines.length - 1)
  lines[at] = `${on ? GRAPHQL : 'POST'} ${lines[at].trim().replace(METHODS, '')}`
  if (on) {
    const got = graphqlOfJson(body)
    return joinGraphql(lines.join('\n'), got ? { text: got.text, variables: got.variables ?? '' } : splitGraphql(body))
  }
  const { text: query, variables } = splitGraphql(body)
  const typed = lines.some((l) => /^\s*content-type\s*:/i.test(l))
  return joinHttpText([...lines, ...(typed ? [] : ['Content-Type: application/json'])].join('\n'), `{\n  "query": ${JSON.stringify(query)},\n  "variables": ${variables || '{}'}\n}`)
}
/** The .http text → a request (comments # and // on top are skipped; no method — GET). */
export function parseHttpText(text: string): HttpText {
  const lines = text.replace(/\r/g, '').split('\n')
  const at = addressLines(lines)
  const first = (lines[at.first] ?? '').trim()
  const m = METHODS.exec(first)
  const method = m ? m[1].toUpperCase() : 'GET'
  const line = (m ? first.slice(m[0].length) : first).replace(/\s+HTTP\/[\d.]+$/i, '').trim()
  const url = line + lines.slice(at.first + 1, at.after).map((l) => l.trim()).join('')
  let i = at.after
  const headers: Array<[string, string]> = []
  for (; i < lines.length && lines[i].trim(); i++) {
    if (/^\s*(#|\/\/)/.test(lines[i])) continue
    const h = /^\s*([^:\s]+)\s*:\s*(.*)$/.exec(lines[i])
    if (h) headers.push([h[1], h[2]])
  }
  const body = lines.slice(i + 1).join('\n').replace(/\s+$/, '')
  return { method, url, headers, body }
}
/** A body is JSON: its type says so, or no type is given and it starts as one. */
const isJsonBody = (body: string, contentType: string) => /json/i.test(contentType) || (!contentType && /^\s*[[{]/.test(body))
/** The body filled with the note's values: in a JSON one a value inside a string is escaped, any other body takes it as it is. */
export function fillBody(template: string, contentType: string, ctx: Values): ReturnType<typeof interpolate> & { json: boolean } {
  const plain = interpolate(template, ctx)
  return isJsonBody(plain.text, contentType) ? { ...interpolateJson(template, ctx), json: true } : { ...plain, json: false }
}
/** The messages of a stream as a block gives them: each one's data parsed when it is JSON. */
type StreamMessage = { dir?: string; event?: string; id?: string; data: unknown }
function feedList(feed: HttpFeed): StreamMessage[] {
  const parsed = (text: string): unknown => {
    try {
      return JSON.parse(text)
    } catch {
      return text
    }
  }
  return feed.messages.map((m) => ({ ...(feed.kind === 'ws' ? { dir: m.dir } : {}), ...(m.event ? { event: m.event } : {}), ...(m.id ? { id: m.id } : {}), data: m.binary ? m.text : parsed(m.text) }))
}
/** A stream's messages as the answer's body. */
export const feedAsBody = (feed: HttpFeed): string => JSON.stringify(feedList(feed), null, 2)
/** The latest message that came (not one of ours). */
const lastCame = (list: readonly StreamMessage[]): StreamMessage | null => list.findLast((m) => m.dir !== 'out') ?? null
const lowerHeaders = (headers: ReadonlyArray<[string, string]>) => Object.fromEntries(headers.map(([k, v]) => [k.toLowerCase(), v]))
/** A stream's answer while it goes on, in the shape of a whole one. */
export function streamAnswer(h: { status: number; statusText: string; headers: Array<[string, string]>; url: string }, feed: HttpFeed): Record<string, unknown> {
  const body = feedList(feed)
  return { status: h.status, ok: isGoodStatus(h.status), statusText: h.statusText, headers: lowerHeaders(h.headers), body, message: lastCame(body), url: h.url }
}
/** An answer that is no failure: 2xx, a WebSocket opened. */
export const isGoodStatus = (s: number): boolean => (s >= 200 && s < 300) || s === 101
/**
 * The answer as the context keeps it: { status, ok, statusText, headers (lower case), body (JSON parsed), time, size,
 * url }; a stream's (`stream`) — its latest message too.
 */
export function publishedAnswer(r: { status: number; statusText: string; headers: Array<[string, string]>; body: string; time: number; size: number; url: string }, stream = false): Record<string, unknown> {
  let body: unknown = r.body
  try {
    if (/^\s*[[{]/.test(r.body)) body = JSON.parse(r.body)
  } catch {
    // text
  }
  return { status: r.status, ok: isGoodStatus(r.status), statusText: r.statusText, headers: lowerHeaders(r.headers), body, ...(stream && Array.isArray(body) ? { message: lastCame(body as StreamMessage[]) } : {}), time: r.time, size: r.size, url: r.url }
}
