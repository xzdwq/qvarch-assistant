import { jsonWriter } from './jsonTemplate'

/** A row of params / headers / a form: off rows are kept but not sent. */
export interface HttpKV {
  on: boolean
  key: string
  value: string
  /** A secret (a token, a cookie): shown hidden, kept encrypted on disk (Windows DPAPI). Variables only. */
  secret?: boolean
  /** The value is a file's path: the file is sent. Rows of a form only. */
  file?: boolean
}
export const kv = (key = '', value = '', on = true): HttpKV => ({ on, key, value })

/** A variable's place in a request: `{{name}}`. */
const VAR_PLACE = /\{\{\s*([\w.-]+)\s*\}\}/g
/** `{{name}}` → its value (unknown names stay as they are); `write` — how it goes in at its offset (none — as it is). */
export function fill(s: string, vars: Record<string, string>, write: (value: string, at: number) => string = (v) => v): string {
  return s.replace(VAR_PLACE, (m, k: string, at: number) => (Object.hasOwn(vars, k) ? write(vars[k], at) : m))
}
/** A JSON body filled: a value inside a string is escaped, elsewhere it goes as it is. */
export const fillJson = (s: string, vars: Record<string, string>): string => fill(s, vars, jsonWriter(s, VAR_PLACE))
/** A JSON body as its shape is checked before the run: every `{{name}}`, known or not, as some value there. */
export function jsonSample(s: string): string {
  const write = jsonWriter(s, VAR_PLACE)
  // (in a string the quotes come escaped: any text there is right)
  return s.replace(VAR_PLACE, (_m, _k: string, at: number) => write('"x"', at))
}
/** The names a text asks for that have no value. */
export function missingVars(s: string, vars: Record<string, string>): string[] {
  return [...new Set([...s.matchAll(VAR_PLACE)].map((m) => m[1]).filter((k) => !Object.hasOwn(vars, k)))]
}
