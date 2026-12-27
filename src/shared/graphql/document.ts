import { GraphQLError, Kind, parse, print, type OperationDefinitionNode, type VariableDefinitionNode } from 'graphql'
import { fill, fillJson, missingVars } from '../httpFill'

/**
 * A GraphQL request of the HTTP section: its text read (the operations, where it is broken), what is sent, what an
 * answer says went wrong (a GraphQL server answers 200 to a failed query too).
 */

export interface GraphqlBody {
  /** The document: one operation or several, fragments. */
  text: string
  /** The variables, a JSON object as text. */
  variables?: string
  /** The operation to run, when there are several. */
  operation?: string
}
export interface GraphqlVariable {
  name: string
  type: string
  /** It has to be given: not null and with no default. */
  required: boolean
}
export interface GraphqlOperation {
  name?: string
  kind: 'query' | 'mutation' | 'subscription'
  variables: GraphqlVariable[]
  /** It asks for the schema only (`__schema`, `__type`): no one's data. */
  introspection: boolean
}
type Vars = Record<string, string>

const variableOf = (v: VariableDefinitionNode): GraphqlVariable => ({ name: v.variable.name.value, type: print(v.type), required: v.type.kind === Kind.NON_NULL_TYPE && !v.defaultValue })
const operationOf = (d: OperationDefinitionNode): GraphqlOperation => ({
  ...(d.name ? { name: d.name.value } : {}),
  kind: d.operation,
  variables: (d.variableDefinitions ?? []).map(variableOf),
  introspection: d.selectionSet.selections.every((s) => s.kind === Kind.FIELD && s.name.value.startsWith('__')),
})
/** Why a text does not read, with its place. */
function brokenWords(e: unknown): string {
  if (!(e instanceof GraphQLError)) return e instanceof Error ? e.message : String(e)
  const at = e.locations?.[0]
  return `${at ? `строка ${at.line}, столбец ${at.column}: ` : ''}${e.message.replace(/^Syntax Error:\s*/, '')}`
}

/** The operations of a document, or why it does not read. */
export function readGraphql(text: string): { operations: GraphqlOperation[]; error?: string } {
  if (!text.trim()) return { operations: [], error: 'запрос пуст' }
  try {
    const operations = parse(text).definitions.flatMap((d) => (d.kind === Kind.OPERATION_DEFINITION ? [operationOf(d)] : []))
    return operations.length ? { operations } : { operations, error: 'нет ни одной операции — query или mutation' }
  } catch (e) {
    return { operations: [], error: brokenWords(e) }
  }
}
/** The operation a body runs: the only one, or the one picked; thrown in words when there is none to run. */
export function pickedOperation(text: string, picked: string | undefined): GraphqlOperation {
  const { operations, error } = readGraphql(text)
  if (error) throw new Error(`GraphQL: ${error}`)
  if (operations.length === 1) return operations[0]
  const op = operations.find((o) => o.name && o.name === picked)
  if (op) return op
  const names = operations.map((o) => o.name ?? '(без имени)').join(', ')
  throw new Error(picked ? `GraphQL: нет операции «${picked}» — есть ${names}` : `GraphQL: операций несколько (${names}) — выберите одну`)
}
/** The document laid out; one that does not read — as it was. */
export function formatGraphql(text: string): string {
  try {
    // (the printer drops comments: a text with them is left alone)
    return /^\s*#|\s#/m.test(text) ? text : print(parse(text))
  } catch {
    return text
  }
}

export interface GraphqlPayload {
  query: string
  variables?: Record<string, unknown>
  operationName?: string
}
/** What is sent, the app's variables `{{…}}` filled; thrown in words when it cannot be. */
export function graphqlPayload(b: GraphqlBody, vars: Vars): GraphqlPayload {
  const query = fill(b.text, vars)
  const unknown = missingVars(query, vars)
  const op = unknown.length && readGraphql(query).error ? undefined : pickedOperation(query, b.operation)
  if (!op) throw new Error(`GraphQL: не заданы переменные ${unknown.map((n) => `{{${n}}}`).join(', ')}`)
  if (op.kind === 'subscription') throw new Error('GraphQL: подписки (subscription) не поддерживаются — только query и mutation')
  const variables = graphqlVariables(b, vars)
  return { query, ...(variables ? { variables } : {}), ...(op.name ? { operationName: op.name } : {}) }
}
/** The variables given (undefined — none); not a JSON object — thrown. */
export function graphqlVariables(b: GraphqlBody, vars: Vars): Record<string, unknown> | undefined {
  const text = fillJson(b.variables ?? '', vars)
  if (!text.trim()) return undefined
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch (e) {
    throw new Error(`Переменные GraphQL — не JSON: ${e instanceof Error ? e.message : String(e)}`)
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Переменные GraphQL — это объект JSON: {"id": 1}')
  return v as Record<string, unknown>
}
/** The same as far as it reads (to be copied as code): a broken part goes as it is written. */
export function graphqlDraft(b: GraphqlBody, vars: Vars): string {
  try {
    return JSON.stringify(graphqlPayload(b, vars))
  } catch {
    return JSON.stringify({ query: fill(b.text, vars), ...(b.variables?.trim() ? { variables: b.variables } : {}), ...(b.operation ? { operationName: b.operation } : {}) })
  }
}
/** A body may change data: it is not surely a query (a mutation; a text that does not read — taken for one). */
export function graphqlChanges(b: GraphqlBody, vars: Vars): boolean {
  try {
    return pickedOperation(fill(b.text, vars), b.operation).kind !== 'query'
  } catch {
    return true
  }
}
/** A JSON body that is a GraphQL request (a copied cURL): the GraphQL body of it. */
export function graphqlOfJson(text: string): GraphqlBody | undefined {
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch {
    return undefined
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
  const { query, variables, operationName, ...rest } = v as Record<string, unknown>
  // (anything more — a persisted query's hash — would be lost: such a body stays JSON)
  if (typeof query !== 'string' || Object.keys(rest).length || readGraphql(query).error) return undefined
  const given = variables && typeof variables === 'object' && Object.keys(variables).length ? JSON.stringify(variables, null, 2) : ''
  return { text: query, ...(given ? { variables: given } : {}), ...(typeof operationName === 'string' && operationName ? { operation: operationName } : {}) }
}

interface AnswerError {
  message?: unknown
  path?: unknown
  extensions?: { code?: unknown; errorType?: unknown }
}
const errorsIn = (text: string): AnswerError[] => {
  try {
    const v = JSON.parse(text) as { errors?: unknown } | null
    return Array.isArray(v?.errors) ? (v.errors as AnswerError[]).filter((e) => !!e && typeof e === 'object') : []
  } catch {
    return []
  }
}
/** The errors an answer names, a line each: the words, the field, the code. */
export const graphqlErrors = (text: string): string[] =>
  errorsIn(text).map((e) => {
    const code = e.extensions?.code ?? e.extensions?.errorType
    const about = [Array.isArray(e.path) && e.path.length ? e.path.join('.') : '', typeof code === 'string' ? code : ''].filter(Boolean)
    return `${typeof e.message === 'string' ? e.message : 'ошибка без описания'}${about.length ? ` (${about.join(', ')})` : ''}`
  })
/** An answer says «not signed in»: by its status, or by the code GraphQL servers give. */
export const saysSignIn = (status: number, text: string): boolean => status === 401 || errorsIn(text).some((e) => e.extensions?.code === 'UNAUTHENTICATED')

/** An operation put into a body: added after what is there, picked, its variables — to those there. */
export function withOperation(b: GraphqlBody, op: { name: string; text: string; variables: Record<string, unknown> }): GraphqlBody {
  const taken = new Set(readGraphql(b.text).operations.map((o) => o.name))
  let name = op.name
  for (let n = 2; taken.has(name); n++) name = `${op.name}${n}`
  const text = name === op.name ? op.text : op.text.replace(op.name, name)
  let given: Record<string, unknown> = {}
  try {
    given = graphqlVariables(b, {}) ?? {}
  } catch {
    // (what does not read stays as it is written)
    return { text: b.text.trim() ? `${b.text.trimEnd()}\n\n${text}` : text, variables: b.variables, operation: name }
  }
  const all = { ...op.variables, ...given }
  return { text: b.text.trim() ? `${b.text.trimEnd()}\n\n${text}` : text, variables: Object.keys(all).length ? JSON.stringify(all, null, 2) : '', operation: name }
}
