import { TOOL_RISKS, type ToolRisk } from '../agent/toolPolicy'
import type { ActionValue } from '../values/value'
import { showValue, valueType } from '../values/values'
import { isFrom, missingParam, paramFor, type ActionDone, type ActionParam, type AppAction, type Plan, type PlanStep, type StepValue } from './action'

/** A chain of actions as data: put together, checked, said in words, done step by step. */

export type ActionOf = (id: string) => AppAction | undefined
export const PLAN_MAX = 10
/** The most steps a chain puts in by itself. */
const BRIDGES_MAX = 2

// ---------- put together ----------
/**
 * The ways a value gets into an action: straight, or through the fewest steps that only open what is needed (`bridge`,
 * never a risky one). Several as short — all of them; none — it cannot.
 */
export function waysTo(from: { type: string; value: ActionValue }, action: AppAction, all: readonly AppAction[]): Plan[] {
  const bridges = all.filter((a) => a.bridge && a.gives && a.risk !== 'risky' && a.id !== action.id)
  let paths: Array<{ plan: Plan; type: string }> = [{ plan: [], type: from.type }]
  const step = (a: AppAction, p: { plan: Plan; type: string }): Plan | undefined => {
    const name = paramFor(a, p.type)
    return name === undefined ? undefined : [...p.plan, { do: a.id, with: { [name]: p.plan.length ? { from: p.plan.length - 1 } : from.value } }]
  }
  for (let put = 0; ; put++) {
    const ready = paths.map((p) => step(action, p)).filter((p): p is Plan => !!p)
    if (ready.length || put === BRIDGES_MAX) return ready
    paths = paths.flatMap((p) =>
      bridges.flatMap((b) => {
        const plan = p.plan.some((s) => s.do === b.id) ? undefined : step(b, p)
        return plan && missingParam(b, plan[plan.length - 1].with) === undefined ? [{ plan, type: b.gives! }] : []
      }),
    )
  }
}
/** The plan gone on by an action taking what its last step gives (none — it takes no such). */
export function thenDo(plan: Plan, action: AppAction, get: ActionOf): Plan | undefined {
  const gives = plan.length ? get(plan[plan.length - 1].do)?.gives : undefined
  const name = gives && paramFor(action, gives)
  return name ? [...plan, { do: action.id, with: { [name]: { from: plan.length - 1 } } }] : undefined
}
/** The plan with a value of its last step given. */
export const withValue = (plan: Plan, name: string, value: ActionValue): Plan => plan.map((s, i) => (i === plan.length - 1 ? { ...s, with: { ...s.with, [name]: value } } : s))

/**
 * What of a plan is left to be done again once it is done: the words typed into its last step are gone (what they made is
 * made), words in a step before it — nothing is left; no words — the plan itself.
 */
export function withoutWords(plan: Plan, get: ActionOf): Plan | undefined {
  const typed = (s: PlanStep): string[] => Object.keys(s.with).filter((n) => !isFrom(s.with[n]) && get(s.do)?.takes?.[n]?.type === 'text')
  if (!plan.some((s) => typed(s).length)) return plan
  const last = plan[plan.length - 1]
  if (plan.slice(0, -1).some((s) => typed(s).length)) return undefined
  const gone = typed(last)
  return [...plan.slice(0, -1), { ...last, with: Object.fromEntries(Object.entries(last.with).filter(([n]) => !gone.includes(n))) }]
}

// ---------- checked ----------
/** A plan as it came from outside (the AI): its shape made sure of. */
export function readPlan(raw: unknown): Plan {
  const list = typeof raw === 'string' ? parsed(raw) : raw
  if (!Array.isArray(list) || !list.length) throw new Error('plan — список шагов: [{ "do": "действие", "with": { параметр: значение или { "from": номер шага с 0 } } }]')
  if (list.length > PLAN_MAX) throw new Error(`В плане ${list.length} шагов, можно не больше ${PLAN_MAX}`)
  return list.map((s: unknown, i): PlanStep => {
    const step = s as { do?: unknown; with?: unknown } | null
    if (!step || typeof step.do !== 'string') throw new Error(`Шаг ${i + 1}: нет do — id действия из app_find`)
    const given = step.with ?? {}
    if (typeof given !== 'object' || Array.isArray(given)) throw new Error(`Шаг ${i + 1}: with — объект «параметр: значение»`)
    return { do: step.do.replace(/^action:/, ''), with: Object.fromEntries(Object.entries(given).filter(([, v]) => v !== null && v !== undefined)) as PlanStep['with'] }
  })
}
function parsed(s: string): unknown {
  try {
    return JSON.parse(s)
  } catch {
    return undefined
  }
}

/** The plan with its values as their types have them, or — before anything is done — what is wrong with it, by name. */
export function checkPlan(plan: Plan, get: ActionOf, by: 'person' | 'ai' = 'person'): Plan {
  return plan.map((s, i) => {
    const a = get(s.do)
    if (!a) throw new Error(`Нет действия «${s.do}»: какие есть — app_find`)
    const at = `Шаг ${i + 1}, «${a.title}» (${a.id})`
    if (by === 'ai' && a.ai !== true) throw new Error(`${at}: только для человека — ${a.ai.none}`)
    const takes = a.takes ?? {}
    for (const name of Object.keys(s.with)) if (!Object.hasOwn(takes, name)) throw new Error(`${at}: нет параметра «${name}»${Object.keys(takes).length ? `; есть: ${paramsLine(a)}` : ' — он без параметров'}`)
    const missing = missingParam(a, s.with)
    if (missing) throw new Error(`${at}: не хватает «${missing}» — ${paramLine(missing, takes[missing])}`)
    return { do: a.id, with: Object.fromEntries(Object.entries(s.with).map(([name, v]) => [name, checked(v, takes[name], `${at}: «${name}»`, i, plan, get)])) }
  })
}
function checked(v: StepValue, p: ActionParam, at: string, i: number, plan: Plan, get: ActionOf): StepValue {
  if (isFrom(v)) {
    const source = Number.isInteger(v.from) && v.from >= 0 && v.from < i ? plan[v.from] : undefined
    if (!source) throw new Error(`${at}: from — номер одного из шагов до этого, с 0`)
    const gives = get(source.do)?.gives
    if (gives !== p.type) throw new Error(`${at}: нужно «${valueType(p.type).title}», а шаг ${v.from + 1} даёт ${gives ? `«${valueType(gives).title}»` : 'ничего'}`)
    return v
  }
  const value = readValue(p, v)
  if (value === undefined) throw new Error(`${at}: «${String(v)}» не подходит — ${wantOf(p)}`)
  return value
}
/** A value as a parameter takes it (none — it does not). */
export function readValue(p: ActionParam, v: ActionValue): ActionValue | undefined {
  const value = valueType(p.type).read(String(v))
  if (p.options) return p.options.find((o) => o.id === value)?.id
  if (typeof value === 'number' && ((p.min !== undefined && value < p.min) || (p.max !== undefined && value > p.max))) return undefined
  return value
}
const wantOf = (p: ActionParam): string => (p.options ? p.options.map((o) => `${o.id} (${o.title})`).join(', ') : `${valueType(p.type).title}${p.min !== undefined ? ` от ${p.min} до ${p.max}` : ''}, например ${valueType(p.type).example}`)
const paramLine = (name: string, p: ActionParam): string => `${name}${p.optional ? '?' : ''}: ${p.title} — ${p.options ? p.options.map((o) => o.id).join(' | ') : `${valueType(p.type).title}${p.min === undefined ? '' : ` ${p.min}–${p.max}`}${p.unit ? ` ${p.unit}` : ''}`}`
/** An action's parameters in a line, for the AI. */
export const paramsLine = (a: Pick<AppAction, 'takes'>): string => Object.entries(a.takes ?? {}).map(([n, p]) => paramLine(n, p)).join('; ')

/** The most any of its steps may change. */
export const planRisk = (plan: Plan, get: ActionOf): ToolRisk => plan.reduce<ToolRisk>((max, s) => (TOOL_RISKS.indexOf(get(s.do)?.risk ?? 'read') > TOOL_RISKS.indexOf(max) ? get(s.do)!.risk : max), 'read')

// ---------- said ----------
/** The plan in a line: «Открыть example.com → Следить за ошибками». */
export const planLine = (plan: Plan, get: ActionOf): string => plan.map((s) => stepLine(s, get)).join(' → ')
function stepLine(s: PlanStep, get: ActionOf): string {
  const a = get(s.do)
  if (!a) return s.do
  const shown = Object.entries(s.with).flatMap(([name, v]) => (isFrom(v) || !a.takes?.[name] ? [] : [[name, shownAs(a.takes[name], v)] as const]))
  if (!shown.length) return a.title
  const by = Object.fromEntries(shown)
  if (a.line && [...a.line.matchAll(/\{(\w+)\}/g)].every((m) => m[1] in by)) return a.line.replace(/\{(\w+)\}/g, (_, n: string) => by[n])
  return `${a.title}: ${shown.map(([, v]) => v).join(', ')}`
}
const shownAs = (p: ActionParam, v: ActionValue): string => p.options?.find((o) => o.id === v)?.title ?? `${showValue(p.type, v)}${p.unit ? ` ${p.unit}` : ''}`

// ---------- done ----------
export interface PlanDone {
  /** What each step done said. */
  done: string[]
  /** The step it stopped at, and why (stopped by the person — no reason). */
  failed?: { step: number; why?: string }
  value?: ActionValue
}
/** The steps one after another; one that fails (or the person's stop) ends it — what was done stays done. */
export async function runPlan(plan: Plan, run: (step: string, values: Record<string, ActionValue>) => ActionDone | Promise<ActionDone>, o: { signal?: AbortSignal; onStep?: (step: number) => void } = {}): Promise<PlanDone> {
  const done: string[] = []
  const gave: Array<ActionValue | undefined> = []
  for (const [i, s] of plan.entries()) {
    if (o.signal?.aborted) return { done, failed: { step: i } }
    o.onStep?.(i)
    try {
      const values = Object.entries(s.with).map(([name, v]) => {
        const value = isFrom(v) ? gave[v.from] : v
        if (value === undefined) throw new Error('прошлый шаг не дал нужного значения')
        return [name, value] as const
      })
      const r = await run(s.do, Object.fromEntries(values))
      gave.push(r.value)
      done.push(r.said)
    } catch (e) {
      return { done, failed: { step: i, why: e instanceof Error ? e.message : String(e) } }
    }
  }
  return { done, value: gave.at(-1) }
}
/** How it went, in words (`plan` — the one done). */
export function doneText(r: PlanDone, plan: Plan, get: ActionOf): string {
  const said = r.done.join('; ')
  if (!r.failed) return said
  const at = `«${stepLine(plan[r.failed.step], get)}»`
  return [said && `Сделано: ${said}`, r.failed.why ? `Не вышло ${at}: ${r.failed.why}` : `Остановлено перед ${at}`].filter(Boolean).join('. ')
}
