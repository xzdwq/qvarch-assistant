import { isDeepStrictEqual } from 'node:util'

/**
 * `pm.expect(…)` — the assertions Postman's scripts use most (chai's words): `.to.equal`, `.eql`, `.be.true`,
 * `.be.a('string')`, `.include`, `.have.property`, `.have.lengthOf`, `.above` / `.below`, `.not`, `.match`…
 */
const show = (v: unknown): string => {
  const s = typeof v === 'string' ? `«${v}»` : (JSON.stringify(v) ?? String(v))
  return s.length > 120 ? `${s.slice(0, 119)}…` : s
}
/** (a script's objects are of another context: compared by what they hold) */
const plain = (v: unknown): unknown => (v && typeof v === 'object' ? (JSON.parse(JSON.stringify(v)) as unknown) : v)
const same = (a: unknown, b: unknown) => isDeepStrictEqual(plain(a), plain(b))
const kindOf = (v: unknown): string => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v)
const sizeOf = (v: unknown): number => (v as { length?: number } | undefined)?.length ?? Object.keys((v as object) ?? {}).length
/** A pattern of any context. */
const matches = (pattern: unknown, text: unknown) => new RegExp((pattern as RegExp).source, (pattern as RegExp).flags).test(String(text))
function holds(v: unknown, part: unknown): boolean {
  if (typeof v === 'string') return v.includes(String(part))
  if (Array.isArray(v)) return v.some((x) => same(x, part))
  return !!v && typeof v === 'object' && Object.entries((part ?? {}) as object).every(([k, x]) => same((v as Record<string, unknown>)[k], x))
}
/** A field by its name, or — `nested` — by a path «a.b[0]». */
const at = (v: unknown, path: string, nested: boolean): unknown => (nested ? path.split(/[.[\]]+/).filter(Boolean) : [path]).reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], v)

/** Checked without arguments: `expect(x).to.be.true`. */
const FLAGS: Record<string, { says: string; test: (v: unknown) => boolean }> = {
  true: { says: 'true', test: (v) => v === true },
  false: { says: 'false', test: (v) => v === false },
  null: { says: 'null', test: (v) => v === null },
  undefined: { says: 'undefined', test: (v) => v === undefined },
  exist: { says: 'есть', test: (v) => v !== null && v !== undefined },
  ok: { says: 'не пусто', test: (v) => !!v },
  empty: { says: 'пустое', test: (v) => sizeOf(v) === 0 },
}
/** Checked with arguments: `expect(x).to.equal(1)`. */
const TESTS: Record<string, { says: string; test: (v: unknown, a: unknown[]) => boolean }> = {
  equal: { says: 'равно', test: (v, [x]) => v === x },
  eql: { says: 'равно', test: (v, [x]) => same(v, x) },
  above: { says: 'больше', test: (v, [x]) => Number(v) > Number(x) },
  below: { says: 'меньше', test: (v, [x]) => Number(v) < Number(x) },
  least: { says: 'не меньше', test: (v, [x]) => Number(v) >= Number(x) },
  most: { says: 'не больше', test: (v, [x]) => Number(v) <= Number(x) },
  within: { says: 'в пределах', test: (v, [a, b]) => Number(v) >= Number(a) && Number(v) <= Number(b) },
  match: { says: 'подходит под', test: (v, [re]) => matches(re, v) },
  lengthOf: { says: 'длины', test: (v, [n]) => sizeOf(v) === n },
  oneOf: { says: 'одно из', test: (v, [list]) => (list as unknown[]).some((x) => same(x, v)) },
  keys: { says: 'с полями', test: (v, a) => a.flat().every((k) => Object.hasOwn((v ?? {}) as object, String(k))) },
}
const ALIASES: Record<string, string> = { eq: 'equal', equals: 'equal', eqls: 'eql', gt: 'above', greaterThan: 'above', lt: 'below', lessThan: 'below', gte: 'least', lte: 'most', length: 'lengthOf', key: 'keys', matches: 'match' }
/** Words that only make it read well. */
const LINKS = ['to', 'be', 'been', 'is', 'that', 'which', 'and', 'has', 'have', 'with', 'at', 'of', 'same', 'all', 'any']

export type Expectation = Record<string, unknown>
/** An assertion over a value; more words of one's own — `extra` (`pm.response.to.have.status`). */
export function expectOf(value: unknown, note = '', extra: (assert: (ok: boolean, says: string) => void) => Record<string, (...a: unknown[]) => void> = () => ({})): Expectation {
  const is = { not: false, deep: false, nested: false }
  const chain: Expectation = {}
  const assert = (ok: boolean, says: string) => {
    const wrong = ok === is.not
    const expected = `${note ? `${note}: ` : ''}${show(value)} — ожидалось ${is.not ? 'не ' : ''}${says}`
    is.not = false
    if (wrong) throw new Error(expected)
  }
  const getter = (name: string, get: () => unknown) => Object.defineProperty(chain, name, { get, configurable: true })
  for (const w of LINKS) getter(w, () => chain)
  for (const w of Object.keys(is) as Array<keyof typeof is>) getter(w, () => ((is[w] = true), chain))
  for (const [w, f] of Object.entries(FLAGS)) getter(w, () => (assert(f.test(value), f.says), chain))
  const method = (name: string, f: (...a: unknown[]) => void) => (chain[name] = (...a: unknown[]) => (f(...a), chain))
  for (const [w, t] of Object.entries(TESTS)) method(w, (...a) => assert((w === 'equal' && is.deep ? TESTS.eql : t).test(value, a), `${t.says} ${a.map(show).join(', ')}`))
  for (const [alias, name] of Object.entries(ALIASES)) chain[alias] = chain[name]
  // (a word that is both: `.to.include('x')`, `.to.be.a('string')`, `.to.have.property('id').that.is.a('number')`)
  const include = (...a: unknown[]) => (assert(holds(value, a[0]), `содержит ${show(a[0])}`), chain)
  for (const w of ['include', 'includes', 'contain', 'contains']) chain[w] = include
  const isA = (...a: unknown[]) => (assert(kindOf(value) === String(a[0]).toLowerCase(), `типа ${String(a[0])}, а не ${kindOf(value)}`), chain)
  chain.a = isA
  chain.an = isA
  chain.property = (name: string, ...expected: unknown[]) => {
    const got = at(value, String(name), is.nested)
    assert(got !== undefined && (!expected.length || same(got, expected[0])), `с полем ${String(name)}${expected.length ? ` = ${show(expected[0])}` : ''}`)
    return expectOf(got, note)
  }
  for (const [name, f] of Object.entries(extra(assert))) method(name, f)
  return chain
}
