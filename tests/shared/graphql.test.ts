import { describe, expect, it } from 'vitest'
import { BODY_MODES, emptyHttpDoc, newRequest, pickBodyMode, stopReason, type HttpDoc, type HttpRequest } from '../../src/shared/http'
import { formatGraphql, graphqlErrors, graphqlOfJson, graphqlPayload, readGraphql, saysSignIn, withOperation } from '../../src/shared/graphql/document'
import { findFields, operationFor, schemaFields, schemaFrom, typeText } from '../../src/shared/graphql/schema'
import { bringsLogin, innerStep, rootStep, whoIn, whoQuery } from '../../src/shared/graphql/whoAmI'
import { guardQuestion, mayChange } from '../../src/shared/httpGuard'
import { HTTP_CODE } from '../../src/shared/httpCode'
import { parseCurl } from '../../src/shared/httpCurl'
import { schemaAnswer } from '../../src/renderer/src/app/http/features/graphql/agent'
import { spec } from '../../src/renderer/src/app/http/features/graphql/spec'

const TWO = 'query A($id: ID!, $n: Int = 5) { user(id: $id, n: $n) { name } }\nmutation B { drop }'
const gql = (text: string, more: Partial<HttpRequest['body']> = {}): HttpRequest => {
  const r = { ...newRequest('G'), url: 'https://x.test/graphql' }
  pickBodyMode(r, 'graphql')
  Object.assign(r.body, { text, ...more })
  return r
}

describe('a GraphQL document', () => {
  it('reads its operations, their variables; a broken one is told with its place', () => {
    expect(readGraphql(TWO).operations).toMatchObject([
      { name: 'A', kind: 'query', introspection: false, variables: [{ name: 'id', type: 'ID!', required: true }, { name: 'n', required: false }] },
      { name: 'B', kind: 'mutation' },
    ])
    expect(readGraphql('{ __schema { types { name } } }').operations[0].introspection).toBe(true)
    expect(readGraphql('{ a').error).toMatch(/^строка 1, столбец 4: /)
    expect(readGraphql(' ').error).toMatch(/пуст/)
    expect(readGraphql('fragment F on U { id }').error).toMatch(/ни одной операции/)
  })
  it('what is sent: the only operation by its name, one of several — picked', () => {
    expect(graphqlPayload({ text: 'query A { a }' }, {})).toEqual({ query: 'query A { a }', operationName: 'A' })
    expect(graphqlPayload({ text: '{ a }', operation: 'Gone' }, {})).toEqual({ query: '{ a }' })
    expect(graphqlPayload({ text: TWO, operation: 'B', variables: '{"id": {{id}}}' }, { id: '7' })).toMatchObject({ operationName: 'B', variables: { id: 7 } })
    expect(() => graphqlPayload({ text: TWO }, {})).toThrow(/несколько \(A, B\)/)
    expect(() => graphqlPayload({ text: TWO, operation: 'C' }, {})).toThrow(/нет операции «C»/)
    expect(() => graphqlPayload({ text: 'subscription { a }' }, {})).toThrow(/не поддерживаются/)
    expect(() => graphqlPayload({ text: '{ a }', variables: '[1]' }, {})).toThrow(/объект JSON/)
    expect(() => graphqlPayload({ text: '{ a }', variables: '{' }, {})).toThrow(/не JSON/)
    expect(() => graphqlPayload({ text: '{ {{field}} }' }, {})).toThrow(/не заданы переменные \{\{field\}\}/)
    expect(graphqlPayload({ text: '{ {{field}} }' }, { field: 'a' }).query).toBe('{ a }')
  })
  it('goes by POST; into cURL and code as JSON; back from a copied cURL', () => {
    const r = gql('query A { a }', { variables: '{"x":1}' })
    expect(r.method).toBe('POST')
    expect(JSON.parse(BODY_MODES.graphql.encode(r.body, {}) as string)).toEqual({ query: 'query A { a }', variables: { x: 1 }, operationName: 'A' })
    expect(HTTP_CODE.js.make(r, {})).toContain('"query": "query A { a }"')
    expect(HTTP_CODE.python.make(r, {})).toContain('json={')
    const back = parseCurl(`curl 'https://x.test/graphql' -H 'content-type: application/json' --data-raw '{"operationName":"A","variables":{"x":1},"query":"query A { a }"}'`).request
    expect(back.body).toMatchObject({ mode: 'graphql', text: 'query A { a }', operation: 'A' })
    expect(graphqlOfJson('{"query":"слова для поиска"}')).toBeUndefined()
    expect(graphqlOfJson('{"query":"{ a }","extensions":{"persistedQuery":{}}}')).toBeUndefined()
  })
  it('laid out; one with comments, or broken — as it was', () => {
    expect(formatGraphql('{a{b}}')).toBe('{\n  a {\n    b\n  }\n}')
    expect(formatGraphql('# важно\n{a}')).toBe('# важно\n{a}')
    expect(formatGraphql('{a')).toBe('{a')
  })
  it('an operation put in: beside the ones there, under a free name, its variables — to those given', () => {
    const op = { name: 'User', text: 'query User { user }', variables: { id: '', x: 1 } }
    expect(withOperation({ text: '' }, op)).toMatchObject({ text: 'query User { user }', operation: 'User' })
    const next = withOperation({ text: 'query User { a }', variables: '{"id":"7"}' }, op)
    expect(next.operation).toBe('User2')
    expect(readGraphql(next.text).operations.map((o) => o.name)).toEqual(['User', 'User2'])
    expect(JSON.parse(next.variables!)).toEqual({ id: '7', x: 1 })
    expect(withOperation({ text: '', variables: '{oops' }, op).variables).toBe('{oops')
  })
})

describe('a GraphQL answer', () => {
  it('names its errors though its status is 200; a folder’s run stops on them', () => {
    const errors = graphqlErrors('{"data":null,"errors":[{"message":"Нет поля","path":["a",0],"extensions":{"code":"BAD"}},{}]}')
    expect(errors).toEqual(['Нет поля (a.0, BAD)', 'ошибка без описания'])
    expect(graphqlErrors('<html>')).toEqual([])
    expect(stopReason('error', { logs: [], vars: {}, chain: [], hasResult: false, answerErrors: errors })).toMatch(/Нет поля/)
  })
  it('says «not signed in» by its status or its code', () => {
    expect(saysSignIn(401, '')).toBe(true)
    expect(saysSignIn(200, '{"errors":[{"message":"x","extensions":{"code":"UNAUTHENTICATED"}}]}')).toBe(true)
    expect(saysSignIn(200, '{"data":{}}')).toBe(false)
  })
})

describe('a protected environment and GraphQL', () => {
  const doc: HttpDoc = { ...emptyHttpDoc(), envs: [{ id: 'e', name: 'Бой', vars: [], protected: true }], env: 'e' }
  it('a query goes, a mutation (or a text that does not read) asks', () => {
    expect(guardQuestion(doc, [gql('{ a }')])).toBeUndefined()
    expect(guardQuestion(doc, [gql(TWO, { operation: 'A' })])).toBeUndefined()
    for (const r of [gql(TWO, { operation: 'B' }), gql('mutation { a }'), gql('{ a'), { ...gql('{ a }'), method: 'PUT' as const }]) expect(guardQuestion(doc, [r])).toMatch(/защищено/)
    expect(mayChange(doc, [gql('{ a }')])).toBe(false)
  })
})

const SDL = `
"Люди" type User { id: ID! name: String friends(first: Int!): [User] posts: Posts old: String @deprecated }
type Posts { edges: [Edge] } type Edge { node: Post } type Post { id: ID title: String }
type Cat { id: ID! says: String } type Dog { id: ID says: Int }
union Pet = Cat | Dog
input Where { id: ID! deep: Deep! note: String } input Deep { on: Boolean! kind: Kind! } enum Kind { A B }
type Query { "Один человек" user(id: ID!): User  users(where: Where!, first: Int): [User]  pets: [Pet]  version: String! }
type Mutation { rename(id: ID!, name: String!): User }`

describe('a schema', () => {
  const s = schemaFrom(SDL)
  it('is read from SDL and from an answer; its operations are found', () => {
    expect(schemaFields(s).map((f) => `${f.kind} ${f.name}`)).toEqual(['query user', 'query users', 'query pets', 'query version', 'mutation rename'])
    expect(schemaFields(s)[0].signature).toBe('user(id: ID!): User')
    expect(findFields(schemaFields(s), 'человек').map((f) => f.name)).toEqual(['user'])
    expect(findFields(schemaFields(s), 'user').map((f) => f.name)).toEqual(['user', 'users'])
    expect(typeText(s, 'Cat')).toContain('says: String')
    expect(() => schemaFrom('{"errors":[{"message":"closed"}]}')).toThrow('closed')
  })
  it('writes an operation ready to run: plain fields, a list’s items, what must be given', () => {
    const one = operationFor(s, 'query', 'user')
    expect(one).toMatchObject({ name: 'User', variables: { id: '' } })
    expect(one.text).toBe('query User($id: ID!) {\n  user(id: $id) {\n    id\n    name\n  }\n}')
    expect(operationFor(s, 'query', 'users').variables).toEqual({ where: { id: '', deep: { on: false, kind: 'A' } } })
    expect(operationFor(s, 'query', 'version').text).toBe('query Version {\n  version\n}')
    // (the union's members disagree on the types of `says`)
    expect(operationFor(s, 'query', 'pets').text).toContain('__typename')
    for (const f of schemaFields(s)) expect(readGraphql(operationFor(s, f.kind, f.name).text).error, f.name).toBeUndefined()
  })
  it('is told to an agent in parts', () => {
    expect(schemaAnswer(s, {})).toContain('query — 4, mutation — 1')
    expect(schemaAnswer(s, { search: 'rename' })).toContain('mutation rename(id: ID!, name: String!): User')
    expect(schemaAnswer(s, { field: 'user' })).toContain('variables: {"id":""}')
    expect(schemaAnswer(s, { type: 'User' })).toContain('type User')
    expect(() => schemaAnswer(s, { type: 'Nope' })).toThrow(/нет типа/)
  })
})

describe('who a server takes us for', () => {
  const t = (kind: string, name: string) => ({ kind, name })
  it('the way to the name: by the convention, never through a field that must be given something', () => {
    expect(rootStep([{ name: 'me', type: t('OBJECT', 'Me') }])).toEqual({ field: 'me', into: 'Me' })
    expect(rootStep([{ name: 'me', args: [{ type: { kind: 'NON_NULL' } }], type: t('OBJECT', 'Me') }, { name: 'viewer', type: { kind: 'NON_NULL', ofType: t('OBJECT', 'V') } }])).toEqual({ field: 'viewer', into: 'V' })
    expect(rootStep([{ name: 'users', type: t('OBJECT', 'U') }])).toBeUndefined()
    expect(innerStep([{ name: 'user', type: t('INTERFACE', 'User') }])).toEqual({ field: 'user', into: 'User' })
    expect(innerStep([{ name: 'id', type: t('SCALAR', 'ID') }, { name: 'name', type: t('SCALAR', 'String') }])).toEqual({ field: 'name' })
    expect(whoQuery(['me', 'user', 'name'])).toBe('query AuthCheck { me { user { name } } }')
  })
  it('a name, no one, not said', () => {
    const path = ['me', 'user', 'name']
    expect(whoIn('{"data":{"me":{"user":{"name":"Имя"}}}}', path)).toBe('Имя')
    expect(whoIn('{"data":{"me":{"user":null}}}', path)).toBeNull()
    expect(whoIn('{"data":{"me":{"user":{"name":null}}}}', path)).toBe('')
    expect(whoIn('{"errors":[]}', path)).toBeUndefined()
  })
  it('a login of its own: by the header; a CSRF token is none', () => {
    expect(bringsLogin([['Authorization', 'x']])).toBe(true)
    expect(bringsLogin([['X-Api-Key', 'x']])).toBe(true)
    expect(bringsLogin([['X-CSRF-Token', 'x'], ['Accept', '*/*']])).toBe(false)
  })
})

describe('GraphQL in an agent’s hands', () => {
  it('given by its fields, told back', () => {
    if ('none' in spec.ai) throw new Error('no agent part')
    const r = newRequest()
    spec.ai.request!.apply(r, { graphql: { query: 'query A { a }', variables: { x: 1 } } }, { items: [] })
    expect(r).toMatchObject({ method: 'POST', body: { mode: 'graphql', text: 'query A { a }' } })
    expect(spec.ai.request!.tell(r, { items: [] })).toMatch(/GraphQL:\nquery A[\s\S]*"x": 1/)
    expect(spec.ai.request!.tell(newRequest(), { items: [] })).toBe('')
  })
})
