/**
 * Who a server takes us for, asked before a request goes in the browser's name. No server is known here: the question
 * is made of its own schema — a field of the convention (`me`, `viewer`…) and the name in it.
 */

/** A field as a light introspection tells it. */
export interface FieldInfo {
  name: string
  args?: Array<{ defaultValue?: string | null; type: TypeInfo }>
  type: TypeInfo
}
interface TypeInfo {
  kind: string
  name?: string | null
  ofType?: TypeInfo | null
}
const FIELDS = 'name args { defaultValue type { kind } } type { kind name ofType { kind name } }'
export const ROOT_FIELDS_QUERY = `query AuthFields { __schema { queryType { fields { ${FIELDS} } } } }`
export const typeFieldsQuery = (type: string): string => `query AuthType { __type(name: ${JSON.stringify(type)}) { fields { ${FIELDS} } } }`

/** The names the current person goes by in a schema's root; the object of it inside; what they are called by. */
const ROOTS = ['me', 'viewer', 'currentUser', 'whoami', 'myself'] as const
const PERSONS = ['user', 'account', 'profile'] as const
const NAMES = ['name', 'displayName', 'fullName', 'login', 'username', 'email', 'id', 'accountId'] as const

const bare = (t: TypeInfo): TypeInfo => (t.kind === 'NON_NULL' && t.ofType ? t.ofType : t)
const free = (f: FieldInfo) => !(f.args ?? []).some((a) => a.type.kind === 'NON_NULL' && a.defaultValue == null)
const isObject = (t: TypeInfo) => t.kind === 'OBJECT' || t.kind === 'INTERFACE'
const pick = (fields: readonly FieldInfo[], names: readonly string[], fits: (t: TypeInfo) => boolean) => names.map((n) => fields.find((f) => f.name === n && free(f) && fits(bare(f.type)))).find(Boolean)

/** One step of the way to the name: the field, and the type to look into next (none — it is the name itself). */
export interface WhoStep {
  field: string
  into?: string
}
const stepOf = (f: FieldInfo | undefined): WhoStep | undefined => f && { field: f.name, ...(isObject(bare(f.type)) && bare(f.type).name ? { into: bare(f.type).name! } : {}) }
export const rootStep = (fields: readonly FieldInfo[]): WhoStep | undefined => stepOf(pick(fields, ROOTS, isObject))
export const innerStep = (fields: readonly FieldInfo[]): WhoStep | undefined => stepOf(pick(fields, NAMES, (t) => t.kind === 'SCALAR') ?? pick(fields, PERSONS, isObject))

/** The question itself: ['me','user','name'] → me { user { name } }. */
export const whoQuery = (path: readonly string[]): string => `query AuthCheck { ${path.join(' { ')}${' }'.repeat(path.length)}`
/** The answer: a name; null — no one is signed in; undefined — it does not say. */
export function whoIn(text: string, path: readonly string[]): string | null | undefined {
  let at: unknown
  try {
    at = (JSON.parse(text) as { data?: unknown }).data
  } catch {
    return undefined
  }
  if (!at || typeof at !== 'object') return undefined
  for (const [i, field] of path.entries()) {
    at = (at as Record<string, unknown>)[field]
    // (a name may be hidden from us though the person is there)
    if (at === null || at === undefined) return i < path.length - 1 ? null : ''
  }
  return String(at)
}
/** The fields a light introspection gave (undefined — it is closed, or it is no GraphQL). */
export function fieldsIn(text: string): FieldInfo[] | undefined {
  try {
    const { data } = JSON.parse(text) as { data?: { __schema?: { queryType?: { fields?: FieldInfo[] } }; __type?: { fields?: FieldInfo[] | null } } }
    return data?.__schema?.queryType?.fields ?? data?.__type?.fields ?? undefined
  } catch {
    return undefined
  }
}

/** A header that brings an authorization of its own (a CSRF token is none). */
const LOGIN_HEADER = /^(proxy-)?authorization$|^cookie$|token|api-?key|secret/i
export const bringsLogin = (headers: ReadonlyArray<readonly [string, string]>): boolean => headers.some(([k]) => LOGIN_HEADER.test(k) && !/csrf|xsrf/i.test(k))
