import type { ApiOp } from '../openapi'
import type { ApiEndpoint } from './model'

// ---------- the Swagger beside it ----------
const segs = (p: string) => p.split('/').filter(Boolean)
/**
 * The spec's operation an endpoint is: the same method, the op's path at the end of the endpoint's (after the
 * server's base path, when it is known): {x} — any one segment, a literal — the same one (an :id never is one).
 * The most literal match wins.
 */
export function matchOp(e: Pick<ApiEndpoint, 'method' | 'path'>, ops: ApiOp[], base = ''): ApiOp | undefined {
  const t = segs(e.path)
  const b = segs(base)
  let best: { op: ApiOp; score: number } | undefined
  for (const op of ops) {
    if (op.method.toUpperCase() !== e.method) continue
    const o = segs(op.path)
    if (o.length > t.length) continue
    const pre = t.slice(0, t.length - o.length)
    // before the op's path: the base path (when the spec names one), else anything — but a bare {x} matches too much
    if (b.length ? pre.join('/').toLowerCase() !== b.join('/').toLowerCase() : false) continue
    let score = 0
    let ok = true
    o.forEach((s, i) => {
      const x = t[pre.length + i]
      if (/^\{.+\}$/.test(s)) return
      if (x === ':id' || x.toLowerCase() !== s.toLowerCase()) ok = false
      else score++
    })
    if (!ok || (!b.length && !score && pre.length)) continue
    if (!best || score > best.score) best = { op, score }
  }
  return best?.op
}
/** The map against a spec: endpoint key → its operation; the spec's operations never called. */
export function compareSpec(list: ApiEndpoint[], ops: ApiOp[], base = ''): { byKey: Record<string, ApiOp>; notCalled: ApiOp[] } {
  const byKey: Record<string, ApiOp> = {}
  const used = new Set<string>()
  for (const e of list) {
    const op = matchOp(e, ops, base)
    if (op) {
      byKey[e.key] = op
      used.add(op.id)
    }
  }
  return { byKey, notCalled: ops.filter((o) => !used.has(o.id)) }
}
