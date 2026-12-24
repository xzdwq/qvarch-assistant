import type { Shape } from './model'
import { SECRET, UUID } from './internal'
import { isIdSeg } from './endpoint'

// ---------- the fields ----------
const MAX_FIELDS = 400
const ARRAY_ITEMS = 10

const typeOf = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v)
function fmtOf(s: string): string | undefined {
  if (UUID.test(s)) return 'uuid'
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(s)) return 'date-time'
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return 'date'
  if (/^[^@\s]+@[^@\s]+\.\w+$/.test(s)) return 'email'
  if (/^https?:\/\//.test(s)) return 'url'
  if (/^-?\d+([.,]\d+)?$/.test(s)) return 'число строкой'
  return undefined
}
/** A body's fields put into a shape: every node by its path, an array's items as [] (its first ones), ids among keys as :id. */
export function shapeAdd(shape: Shape, body: unknown): void {
  shape.bodies++
  const seen = new Set<string>()
  const put = (path: string, v: unknown, key: string) => {
    // (a field may be named as an object's own method: constructor, toString)
    let f = Object.hasOwn(shape.fields, path) ? shape.fields[path] : undefined
    if (!f) {
      if (Object.keys(shape.fields).length >= MAX_FIELDS) return false
      f = shape.fields[path] = { types: [], n: 0, nulls: 0 }
    }
    const t = typeOf(v)
    if (!f.types.includes(t)) f.types.push(t)
    if (!seen.has(path)) {
      seen.add(path)
      f.n++
    }
    if (v === null) f.nulls++
    if (t !== 'object' && t !== 'array' && v !== null && f.ex === undefined) f.ex = SECRET.test(key) ? '•••' : String(v).slice(0, 60)
    if (typeof v === 'string' && !SECRET.test(key)) {
      const k = fmtOf(v)
      if (k && (f.fmt === undefined || f.fmt === k)) f.fmt = k
      else if (f.fmt !== undefined && f.fmt !== k) f.fmt = ''
    }
    return true
  }
  const walk = (v: unknown, path: string, key: string) => {
    if (path && !put(path, v, key)) return
    if (Array.isArray(v)) v.slice(0, ARRAY_ITEMS).forEach((x) => walk(x, `${path}[]`, key))
    else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) {
        const name = isIdSeg(k) ? ':id' : k
        walk(x, path ? `${path}.${name}` : name, k)
      }
  }
  // the body itself an array / a value: its path is «(тело)»
  if (Array.isArray(body) || !body || typeof body !== 'object') {
    put('(тело)', body, '')
    if (Array.isArray(body)) body.slice(0, ARRAY_ITEMS).forEach((x) => walk(x, '(тело)[]', ''))
  } else walk(body, '', '')
}
export const emptyShape = (): Shape => ({ bodies: 0, fields: {} })
