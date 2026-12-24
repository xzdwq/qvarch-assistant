import type { DbKind } from './connection'
import { isPunct, tokens, type Tok } from './tokens'

/** PostgreSQL's types written before a literal (interval '…', date '…'): a parameter there is a syntax error. */
const LITERAL_TYPES = new Set(['interval', 'date', 'time', 'timetz', 'timestamp', 'timestamptz', 'uuid', 'json', 'jsonb'])
/** What may follow an interval literal and changes how it is read (interval '5' day): a cast would read it otherwise. */
const INTERVAL_FIELDS = new Set(['year', 'month', 'day', 'hour', 'minute', 'second'])
/** The type word right before the literal at `i` — written as a cast of its parameter ($1::interval). */
function typeBefore(toks: readonly Tok[], i: number): Tok | undefined {
  const type = toks[i - 1]
  // (after a dot — a column's name, not a type)
  if (type?.t !== 'word' || !LITERAL_TYPES.has(type.v) || isPunct(toks[i - 2], '.')) return undefined
  const next = toks[i + 1]
  return type.v === 'interval' && next?.t === 'word' && INTERVAL_FIELDS.has(next.v) ? undefined : type
}

/**
 * {{ path }} of the note's context into the query — never into its text: outside quotes — a parameter the driver
 * sends apart ($1 for PostgreSQL, ? for the others); a quoted string holding {{ … }} ('%{{q}}%') — the whole string
 * becomes one parameter, its text put together here (the value as it is: a quote, a backslash in it stay the value's
 * own — nothing to break out of). A name ("…", `…`) or a $$-string with {{ … }} — refused (a parameter cannot be a
 * name). PostgreSQL's interval '{{n}} days' — a cast of the parameter ($1::interval). An array goes as one parameter (PostgreSQL: = ANY($1)); MySQL: IN (?) — the driver lists it, escaped.
 */
export function bindSql(sql: string, kind: DbKind, resolve: (path: string) => { ok: boolean; value?: unknown }): { text: string; values: unknown[]; missing: string[]; error?: string } {
  const values: unknown[] = []
  const missing: string[] = []
  const val = (v: unknown) => (v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) ? JSON.stringify(v) : v)
  const place = () => (kind === 'pg' ? `$${values.length}` : '?')
  let out = ''
  let at = 0
  const toks = tokens(sql, kind)
  for (const [i, t] of toks.entries()) {
    if ((t.t === 'qid' || (t.t === 'str' && t.v.startsWith('$'))) && t.v.includes('{{'))
      return { text: sql, values: [], missing: [], error: `Подстановка {{…}} внутри ${t.t === 'qid' ? 'имени в кавычках' : 'строки $$…$$'} не выполняется — значение может быть только параметром (в обычной строке '…' или вне кавычек)` }
    if (t.t === 'str' && t.v.includes('{{')) {
      // the literal's own text (its quotes off, its escapes read) with the values put in — sent as a parameter
      const e = /^[eE]'/.test(t.v)
      const body = t.v.replace(/^[eEnN]?'/, '').replace(/'$/, '')
      const backslash = e || kind === 'mysql'
      const unescaped = (backslash ? body.replace(/\\(.)/g, (_a, c: string) => ({ n: '\n', t: '\t', r: '\r', '0': '\0' })[c] ?? c) : body).replace(/''/g, "'")
      let lost = false
      const text = unescaped.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (all, p: string) => {
        const r = resolve(p)
        if (!r.ok) return (missing.push(p), (lost = true), all)
        return r.value === null || r.value === undefined ? '' : typeof r.value === 'object' ? JSON.stringify(r.value) : String(r.value)
      })
      const type = lost || kind !== 'pg' ? undefined : typeBefore(toks, i)
      out += sql.slice(at, type ? type.at : t.at)
      if (lost) out += t.v
      else {
        values.push(text)
        out += type ? `${place()}::${type.v}` : place()
      }
      at = t.end
      continue
    }
    if (t.t !== 'param' || !t.v.startsWith('{{')) continue
    const p = t.v.slice(2, -2).trim()
    const r = resolve(p)
    out += sql.slice(at, t.at)
    if (!r.ok) {
      missing.push(p)
      out += t.v
    } else {
      values.push(val(r.value))
      out += place()
    }
    at = t.end
  }
  return { text: out + sql.slice(at), values, missing }
}
