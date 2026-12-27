import { kv, type HttpDoc, type HttpEnv, type HttpKV } from '../../../../../../shared/http'
import { addEnv, envNamed, removeEnv } from '../../../../../../shared/httpEnv'
import { textOf } from '../../agentArgs'
import type { AgentArgs } from '../../httpFeature'

/** The variables and the environments in an agent's hands (pure: over the collection given). */
type VarsDoc = Pick<HttpDoc, 'vars' | 'envs' | 'env'>

function envOfAgent(doc: VarsDoc, name: unknown): HttpEnv {
  const wanted = textOf(name, 'env — имя окружения')
  const e = envNamed(doc, wanted)
  if (!e) throw new Error(`Нет окружения «${wanted}». Есть: ${doc.envs?.map((x) => x.name).join(', ') || 'ни одного'}`)
  return e
}
const line = (v: HttpKV) => `  ${v.on ? '' : '(выкл.) '}${v.key}${v.secret ? ' — секрет' : ` = ${v.value}`}`
const listed = (title: string, vars: HttpKV[]) => [title, ...(vars.some((v) => v.key) ? vars.filter((v) => v.key).map(line) : ['  пусто'])].join('\n')
const envTitle = (doc: VarsDoc, e: HttpEnv) => `Окружение «${e.name}»${doc.env === e.id ? ' (выбрано)' : ''}${e.protected ? ' [защищено]' : ''}:`

/** The variables read: an environment's, or all. */
export function varsText(doc: VarsDoc, env?: unknown): string {
  if (env) {
    const e = envOfAgent(doc, env)
    return listed(envTitle(doc, e), e.vars)
  }
  return [listed('Общие:', doc.vars), ...(doc.envs ?? []).map((e) => listed(envTitle(doc, e), e.vars))].join('\n')
}
/** Variables set and taken away; a secret one stays secret whatever is said. */
export function setVars(doc: VarsDoc, a: AgentArgs): string {
  const rows = a.env ? envOfAgent(doc, a.env).vars : doc.vars
  const set = Object.entries((a.set ?? {}) as Record<string, unknown>)
  const remove = Array.isArray(a.remove) ? a.remove.map(String) : []
  if (!set.length && !remove.length) throw new Error('Нечего менять: задай set или remove')
  const bad = set.map(([k]) => k).find((k) => !/^[\w.-]+$/.test(k))
  if (bad !== undefined) throw new Error(`Имя переменной «${bad}»: только латинские буквы, цифры, «_», «-», «.»`)
  for (const [key, value] of set) {
    const text = typeof value === 'string' ? value : JSON.stringify(value)
    const row = rows.filter((r) => r.on && r.key === key).at(-1) ?? rows.find((r) => r.key === key)
    if (row) Object.assign(row, { value: text, on: true }, a.secret === true ? { secret: true } : {})
    else rows.push({ ...kv(key, text), ...(a.secret === true ? { secret: true } : {}) })
  }
  for (let i = rows.length - 1; i >= 0; i--) if (remove.includes(rows[i].key)) rows.splice(i, 1)
  return varsText(doc, a.env)
}
/** An environment made, named, copied, picked, protected (the protection is taken off by the person only). */
export function saveEnv(doc: VarsDoc, a: AgentArgs): string {
  const name = typeof a.name === 'string' ? a.name.trim() : ''
  if (a.protect === false) throw new Error('Защиту окружения снимает только человек: раздел HTTP → {x} → окружение → замок')
  const old = a.env ? envOfAgent(doc, a.env) : undefined
  if (!old && !name) throw new Error('Не задано: name — имя нового окружения')
  if (name && envNamed(doc, name) && envNamed(doc, name) !== old) throw new Error(`Окружение «${name}» уже есть`)
  const from = a.from ? envOfAgent(doc, a.from) : undefined
  const picked = doc.env
  const e = old ?? addEnv(doc, from)
  if (name) e.name = name
  // (a copy of a protected stand is the same stand)
  if (a.protect === true || (!old && from?.protected)) e.protected = true
  doc.env = a.pick === true ? e.id : old ? doc.env : picked
  return (doc.envs ?? []).map((x) => envTitle(doc, x).replace(/:$/, '')).join('\n')
}
export function deleteEnv(doc: VarsDoc, name: unknown): string {
  const e = envOfAgent(doc, name)
  if (e.protected) throw new Error(`Окружение «${e.name}» защищено — удалить его может только человек`)
  removeEnv(doc, e.id)
  return `Удалено окружение «${e.name}»`
}
