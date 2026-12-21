import { UUID, parseJson } from './internal'

// ---------- the endpoint ----------
/** A path's segment that is an id: a uuid, a number, a long hex, a code with digits (PRD-000123), a long token. */
export function isIdSeg(s: string): boolean {
  const d = (s.match(/\d/g) ?? []).length
  return UUID.test(s) || /^\d+$/.test(s) || /^[0-9a-f]{16,}$/i.test(s) || (d >= 3 && s.length >= 5 && /^[\w.~-]+$/.test(s)) || (s.length >= 24 && /^[\w-]+$/.test(s) && d > 0)
}
/** The address's host, its path with ids as :id, its query's keys. */
export function apiPath(url: string): { host: string; path: string; query: string[] } {
  try {
    const u = new URL(url)
    const path = u.pathname
      .split('/')
      .map((s) => (s && isIdSeg(decodeURIComponent(s)) ? ':id' : s))
      .join('/')
    return { host: u.host, path: path || '/', query: [...new Set(u.searchParams.keys())].sort() }
  } catch {
    return { host: '', path: url, query: [] }
  }
}
/** The operation of a GraphQL / JSON-RPC call (the same address for all of them). */
export function opOf(path: string, body?: string): string | undefined {
  const j = parseJson(body) as Record<string, unknown> | undefined
  if (!j || Array.isArray(j)) return undefined
  if (typeof j.query === 'string' && (/graphql/i.test(path) || 'operationName' in j)) {
    if (typeof j.operationName === 'string' && j.operationName) return j.operationName
    const m = /^\s*(query|mutation|subscription)\s+(\w+)/.exec(j.query)
    return m ? m[2] : /^\s*mutation\b/.test(j.query) ? 'mutation' : 'query'
  }
  if (j.jsonrpc && typeof j.method === 'string') return j.method
  return undefined
}
export const endpointKey = (method: string, host: string, path: string, op?: string) => `${method.toUpperCase()} ${host}${path}${op ? ` · ${op}` : ''}`
