import type { HttpDoc, HttpEnv, HttpKV } from './http'
import { stampedId } from './id'
import { takeRunVars, varMapOf } from './httpCollection'

/** The collection's variables as a request sees them: the common ones, over them the environment's (its rows that are on). */
type VarsDoc = Pick<HttpDoc, 'vars' | 'envs' | 'env'>

export const envById = (doc: VarsDoc, id: string | undefined): HttpEnv | undefined => (id ? doc.envs?.find((e) => e.id === id) : undefined)
/** The environment picked (none, or the picked one is gone — undefined: the common variables only). */
export const envOf = (doc: VarsDoc): HttpEnv | undefined => envById(doc, doc.env)

/** An environment by its name (as a note names it). */
export const envNamed = (doc: VarsDoc, name: string): HttpEnv | undefined => doc.envs?.find((e) => e.name === name)

export function docVarMap(doc: VarsDoc, envId = doc.env): Record<string, string> {
  return { ...varMapOf(doc.vars), ...varMapOf(envById(doc, envId)?.vars ?? []) }
}

/**
 * What a run set, put where the requests take it from: a name the environment has (on) — into it, any other — into
 * the common ones. The run's environment deleted meanwhile — nothing is written: its values are not the others'.
 */
export function takeDocVars(doc: VarsDoc, envId: string | undefined, changed: Record<string, string>): boolean {
  const env = envById(doc, envId)
  if (envId && !env) return false
  const own = (k: string) => !!env?.vars.some((v) => v.on && v.key === k)
  const part = (mine: boolean) => Object.fromEntries(Object.entries(changed).filter(([k]) => own(k) === mine))
  const inEnv = env ? takeRunVars(env.vars, part(true)) : false
  return takeRunVars(doc.vars, part(false)) || inEnv
}

const freeName = (doc: VarsDoc, base: string): string => {
  const taken = new Set(doc.envs?.map((e) => e.name))
  for (let i = 1; ; i++) {
    const name = i === 1 ? base : `${base} ${i}`
    if (!taken.has(name)) return name
  }
}
/** A new environment (a copy of `from`, when given), picked at once. */
export function addEnv(doc: VarsDoc, from?: HttpEnv): HttpEnv {
  const vars = from ? (JSON.parse(JSON.stringify(from.vars)) as HttpKV[]) : []
  const env: HttpEnv = { id: stampedId(), name: freeName(doc, from ? `${from.name} (копия)` : 'Окружение'), vars }
  ;(doc.envs ??= []).push(env)
  doc.env = env.id
  // (the one in the collection: reactive where the collection is)
  return doc.envs[doc.envs.length - 1]
}
export function removeEnv(doc: VarsDoc, id: string): void {
  doc.envs = doc.envs?.filter((e) => e.id !== id)
  if (doc.env === id) doc.env = undefined
}

/** A variable offered while `{{` is typed: its value (a secret's — hidden) and where it comes from. */
export interface VarHint {
  name: string
  value: string
  from: string
}
export function varHints(doc: VarsDoc): VarHint[] {
  const out = new Map<string, VarHint>()
  const take = (rows: HttpKV[], from: string) => {
    for (const v of rows) if (v.on && v.key) out.set(v.key, { name: v.key, value: v.secret ? '••••' : v.value, from })
  }
  take(doc.vars, 'общая')
  const env = envOf(doc)
  if (env) take(env.vars, env.name)
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name))
}
/** A variable being typed at the caret: from where its `{{` starts, to where it ends, what is typed of its name. */
export function varTyped(text: string, caret: number): { from: number; to: number; query: string } | undefined {
  const m = /\{\{\s*([\w.-]*)$/.exec(text.slice(0, caret))
  if (!m) return undefined
  // (the rest of the name and its «}}», when they are there already, are replaced too)
  const rest = /^[\w.-]*\s*\}\}/.exec(text.slice(caret))
  return { from: m.index, to: caret + (rest?.[0].length ?? 0), query: m[1] }
}
/** The variables that fit what is typed: those starting with it first. */
export function matchHints(hints: VarHint[], query: string): VarHint[] {
  const q = query.toLowerCase()
  const starts = (h: VarHint) => h.name.toLowerCase().startsWith(q)
  return [...hints.filter(starts), ...hints.filter((h) => !starts(h) && h.name.toLowerCase().includes(q))]
}
