import { SECRET, parseJson } from './internal'

// ---------- secrets ----------
/** The secrets of a body hidden (a JSON — by its keys; a form — key=value). */
export function maskBody(body?: string): string | undefined {
  if (body === undefined) return undefined
  const j = parseJson(body)
  if (j !== undefined) {
    const hide = (v: unknown): unknown =>
      Array.isArray(v) ? v.map(hide) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SECRET.test(k) && (typeof x !== 'object' || x === null) ? '•••' : hide(x)])) : v
    return JSON.stringify(hide(j), null, 2)
  }
  return body.replace(/(^|&)([^=&]+)=([^&]*)/g, (all, a: string, k: string) => (SECRET.test(decodeURIComponent(k)) ? `${a}${k}=•••` : all))
}
export function maskUrl(url: string): string {
  try {
    const u = new URL(url)
    for (const k of [...u.searchParams.keys()]) if (SECRET.test(k)) u.searchParams.set(k, '•••')
    return u.toString()
  } catch {
    return url
  }
}
/**
 * Headers as the map keeps them: names as sent, sorted, values whole — a token too (taken from here into a request of
 * the notebook); the protocol's own (:authority…) left out; a huge value and the count of them limited.
 */
export function headerList(h?: Record<string, string>): Array<[string, string]> | undefined {
  if (!h) return undefined
  const out = Object.entries(h)
    .filter(([k]) => k && !k.startsWith(':'))
    .map(([k, v]): [string, string] => {
      const s = String(v)
      return [k, s.length > 16_000 ? `${s.slice(0, 16_000)}…` : s]
    })
    .sort((a, b) => a[0].toLowerCase().localeCompare(b[0].toLowerCase()))
    .slice(0, 80)
  return out.length ? out : undefined
}
