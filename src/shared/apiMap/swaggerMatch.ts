import type { ApiOp } from '../openapi'
import type { ApiEndpoint } from './model'

// ---------- the Swagger beside it ----------
const segs = (p: string) => p.toLowerCase().split('/').filter(Boolean)

/** An operation ready to be compared: its path's segments, a {x} — undefined (any one segment). */
type SpecPath = { op: ApiOp; path: Array<string | undefined> }
/** A spec's operations by method, their paths taken apart once (a map is compared with all of them at a time). */
type SpecPaths = { base: string[]; byMethod: Map<string, SpecPath[]> }
function specPaths(ops: ApiOp[], base: string): SpecPaths {
  const byMethod = new Map<string, SpecPath[]>()
  for (const op of ops) {
    const method = op.method.toUpperCase()
    const list = byMethod.get(method) ?? []
    if (!list.length) byMethod.set(method, list)
    list.push({ op, path: segs(op.path).map((s) => (/^\{.+\}$/.test(s) ? undefined : s)) })
  }
  return { base: segs(base), byMethod }
}
/** How many literals of the operation's path the endpoint's one has at its end (undefined — it is not that path). */
function literalScore(path: SpecPath['path'], t: string[], from: number): number | undefined {
  let score = 0
  for (let i = 0; i < path.length; i++) {
    if (path[i] === undefined) continue
    const x = t[from + i]
    if (x === ':id' || x !== path[i]) return undefined
    score++
  }
  return score
}
function matchIn(e: Pick<ApiEndpoint, 'method' | 'path'>, spec: SpecPaths): ApiOp | undefined {
  const t = segs(e.path)
  const b = spec.base
  if (b.some((s, i) => t[i] !== s)) return undefined
  let best: { op: ApiOp; score: number } | undefined
  for (const { op, path } of spec.byMethod.get(e.method) ?? []) {
    const before = t.length - path.length
    // before the op's path: the base path (when the spec names one), else anything — but a bare {x} matches too much
    if (b.length ? before !== b.length : before < 0) continue
    const score = literalScore(path, t, before)
    if (score === undefined || (!b.length && !score && before)) continue
    if (!best || score > best.score) best = { op, score }
  }
  return best?.op
}
/**
 * The spec's operation an endpoint is: the same method, the op's path at the end of the endpoint's (after the
 * server's base path, when it is known): {x} — any one segment, a literal — the same one (an :id never is one).
 * The most literal match wins.
 */
export const matchOp = (e: Pick<ApiEndpoint, 'method' | 'path'>, ops: ApiOp[], base = ''): ApiOp | undefined => matchIn(e, specPaths(ops, base))

/** The map against a spec: endpoint key → its operation; the spec's operations never called. */
export function compareSpec(list: ApiEndpoint[], ops: ApiOp[], base = ''): { byKey: Record<string, ApiOp>; notCalled: ApiOp[] } {
  const byKey: Record<string, ApiOp> = {}
  const used = new Set<string>()
  const spec = specPaths(ops, base)
  for (const e of list) {
    const op = matchIn(e, spec)
    if (op) {
      byKey[e.key] = op
      used.add(op.id)
    }
  }
  return { byKey, notCalled: ops.filter((o) => !used.has(o.id)) }
}
