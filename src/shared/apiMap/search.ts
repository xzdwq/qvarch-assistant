import type { ApiEndpoint } from './model'
import { apiPath, isIdSeg } from './endpoint'
import { decoded } from './internal'

// ---------- the search ----------
/** What an endpoint is found by: its method, path, operation, site, query keys, pages, answers, fields, its Swagger words. */
export function searchText(e: ApiEndpoint, summary = ''): string {
  // (not the pages it was called from: a site's admin page /users/… would make «users» find every request it sends)
  return [e.method, e.path, e.op ?? '', e.host, ...e.query, ...Object.keys(e.statuses), ...Object.keys(e.req.fields), ...Object.keys(e.res.fields), summary].join(' ').toLowerCase()
}
/**
 * A search's words, each to be found: an address pasted whole is taken as its path (the ids in it as :id), a path
 * typed with real ids too.
 */
export function searchWords(q: string): string[] {
  return q
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      if (/^https?:\/\//i.test(w)) return apiPath(w).path.toLowerCase()
      if (w.includes('/')) return w.split('?')[0].split('/').map((s) => (s && isIdSeg(decoded(s)) ? ':id' : s)).join('/').toLowerCase()
      return w.toLowerCase()
    })
}
export const searchMatch = (hay: string, words: string[]) => words.every((w) => hay.includes(w))
