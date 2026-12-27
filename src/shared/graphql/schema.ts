import { buildClientSchema, buildSchema, isEnumType, isInputObjectType, isInterfaceType, isLeafType, isListType, isNonNullType, isObjectType, isRequiredArgument, isRequiredInputField, isUnionType, getNamedType, parse, printType, validate, type GraphQLField, type GraphQLInputType, type GraphQLNamedType, type GraphQLSchema, type IntrospectionQuery } from 'graphql'

/** A server's GraphQL schema: read from its answer or a file, searched, an operation of a field written ready to run. */

/** The schema of an introspection's answer (JSON) or of its text (SDL). */
export function schemaFrom(text: string): GraphQLSchema {
  if (!/^\s*\{\s*"/.test(text)) {
    if (!text.trim()) throw new Error('Схема пуста')
    return buildSchema(text, { assumeValidSDL: true })
  }
  const v = JSON.parse(text) as { data?: Partial<IntrospectionQuery> | null; errors?: Array<{ message?: string }> } & Partial<IntrospectionQuery>
  const data = v.data?.__schema ? v.data : v
  if (!data.__schema) throw new Error(v.errors?.[0]?.message ?? 'в ответе нет __schema')
  return buildClientSchema(data as IntrospectionQuery, { assumeValid: true })
}

export const FIELD_KINDS = ['query', 'mutation'] as const
export type FieldKind = (typeof FIELD_KINDS)[number]
export interface SchemaField {
  kind: FieldKind
  name: string
  /** `name(id: ID!): User` */
  signature: string
  about: string
  deprecated: boolean
}
const rootOf = (s: GraphQLSchema, kind: FieldKind) => (kind === 'query' ? s.getQueryType() : s.getMutationType())
const signature = (f: GraphQLField<unknown, unknown>) => `${f.name}${f.args.length ? `(${f.args.map((a) => `${a.name}: ${String(a.type)}`).join(', ')})` : ''}: ${String(f.type)}`
/** All a server is asked for: its queries, its mutations. */
export const schemaFields = (s: GraphQLSchema): SchemaField[] =>
  FIELD_KINDS.flatMap((kind) => Object.values(rootOf(s, kind)?.getFields() ?? {}).map((f) => ({ kind, name: f.name, signature: signature(f), about: f.description ?? '', deprecated: f.deprecationReason != null })))
/** Those a search names: by the name's start, then within it, then by the words about it. */
export function findFields(list: readonly SchemaField[], search: string): SchemaField[] {
  const q = search.trim().toLowerCase()
  if (!q) return [...list]
  const rank = (f: SchemaField) => (f.name.toLowerCase().startsWith(q) ? 0 : f.name.toLowerCase().includes(q) ? 1 : f.about.toLowerCase().includes(q) ? 2 : 3)
  return list
    .map((f) => ({ f, r: rank(f) }))
    .filter((x) => x.r < 3)
    .sort((a, b) => a.r - b.r)
    .map((x) => x.f)
}
/** A type's own text (undefined — no such). */
export function typeText(s: GraphQLSchema, name: string): string | undefined {
  const t = s.getType(name)
  return t && printType(t)
}

// ---------- an operation written ----------

const SAMPLES: Record<string, unknown> = { Int: 0, Float: 0, Boolean: false }
/** A value to start from: of an input — what it must have. */
function sample(type: GraphQLInputType, deep = 0): unknown {
  if (isNonNullType(type)) return sample(type.ofType as GraphQLInputType, deep)
  if (isListType(type)) return []
  if (isEnumType(type)) return type.getValues()[0]?.name ?? ''
  if (isInputObjectType(type)) return deep > 3 ? {} : Object.fromEntries(Object.values(type.getFields()).filter(isRequiredInputField).map((f) => [f.name, sample(f.type, deep + 1)]))
  return SAMPLES[(type as GraphQLNamedType).name] ?? ''
}
/** The fields that hold a list's own items (gone into; other objects are left to the person). */
const HOLDERS: ReadonlySet<string> = new Set(['edges', 'node', 'nodes', 'items'])
const LEAVES_MAX = 12
const MEMBERS_MAX = 3
/** What is asked of a type: its plain fields, a list's items; an object of objects only — the first of them. */
function selection(type: GraphQLNamedType, schema: GraphQLSchema, pad: string, deep = 0): string {
  if (isLeafType(type)) return ''
  const inner = `${pad}  `
  const block = (lines: string[]) => ` {\n${(lines.length ? lines : ['__typename']).map((l) => `${inner}${l}`).join('\n')}\n${pad}}`
  if (isUnionType(type)) return block(['__typename', ...schema.getPossibleTypes(type).slice(0, MEMBERS_MAX).map((t) => `... on ${t.name}${selection(t, schema, inner, deep + 1)}`)])
  if (!isObjectType(type) && !isInterfaceType(type)) return ''
  const free = Object.values(type.getFields()).filter((f) => !f.args.some(isRequiredArgument) && f.deprecationReason == null)
  const leaves = free.filter((f) => isLeafType(getNamedType(f.type)))
  const objects = free.filter((f) => !isLeafType(getNamedType(f.type)))
  const holders = objects.filter((f) => HOLDERS.has(f.name))
  const into = deep > 4 ? [] : holders.length ? holders.slice(0, 1) : leaves.length ? [] : objects.slice(0, 1)
  return block([...leaves.slice(0, LEAVES_MAX).map((f) => f.name), ...into.map((f) => `${f.name}${selection(getNamedType(f.type), schema, inner, deep + 1)}`)])
}
/** A field's operation ready to run: what it must be given — as variables, with values to start from. */
export function operationFor(s: GraphQLSchema, kind: FieldKind, field: string): { name: string; text: string; variables: Record<string, unknown> } {
  const f = rootOf(s, kind)?.getFields()[field]
  if (!f) throw new Error(`В схеме нет ${kind} «${field}»`)
  const name = `${field[0].toUpperCase()}${field.slice(1)}`
  const must = f.args.filter(isRequiredArgument)
  const head = `${kind} ${name}${must.length ? `(${must.map((a) => `$${a.name}: ${String(a.type)}`).join(', ')})` : ''} {\n  ${field}${must.length ? `(${must.map((a) => `${a.name}: $${a.name}`).join(', ')})` : ''}`
  const written = `${head}${selection(getNamedType(f.type), s, '  ')}\n}`
  // (members of a union may disagree on a field's type: then only what is always right)
  const text = validate(s, parse(written)).length ? `${head}${isLeafType(getNamedType(f.type)) ? '' : ' {\n    __typename\n  }'}\n}` : written
  return { name, text, variables: Object.fromEntries(must.map((a) => [a.name, sample(a.type)])) }
}
