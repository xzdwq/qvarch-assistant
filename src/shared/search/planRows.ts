import { isFrom, missingParam, paramFor, textParam, type ActionOption, type ActionParam, type AppAction, type Plan } from '../actions/action'
import { planLine, readValue, thenDo, waysTo, withValue, type ActionOf } from '../actions/plan'
import { calledText, calledWeight, isNamed, matchWeight, normal, queryStems, type CalledText } from '../things/matchWords'
import { splitThingId } from '../things/thing'
import type { ActionValue } from '../values/value'
import { isValueType, showValue, spotValue, typeOfThing, valueType, wholeValue } from '../values/values'
import type { SearchChoice, SearchGroup, SearchLabel, SearchRow } from './rows'

/** The actions in the search line: named, given their values, put into a chain — as rows. */

/** What the rows are made of: the app's actions, and what a setting is set to now. */
export interface ActionBench {
  all: readonly AppAction[]
  get: ActionOf
  now?: (id: string) => ActionValue | undefined
}
interface Given {
  type: string
  value: ActionValue
}
const ROWS_MAX = 6

// ---------- one action ----------
/** A chain being put together, as a label of the line. */
export const planLabel = (plan: Plan, get: ActionOf): SearchLabel => ({ id: `plan:${JSON.stringify(plan)}`, title: planLine(plan, get), icon: get(plan[plan.length - 1].do)?.icon ?? 'zap', plan })

interface Variant extends Pick<ActionOption, 'title' | 'words' | 'cssVar'> {
  value: ActionValue
}
const YES_NO: readonly Variant[] = [
  { value: true, title: 'Включить', words: ['да', 'вкл', 'on'] },
  { value: false, title: 'Выключить', words: ['нет', 'выкл', 'off'] },
]
/** What a parameter is picked from right in its row. */
const variantsOf = (p: ActionParam): readonly Variant[] | undefined => p.options?.map((o) => ({ ...o, value: o.id })) ?? (p.type === 'flag' ? YES_NO : undefined)
/** The one variant the words name (several — none: «тема» is in each of them). */
function variantNamed(list: readonly Variant[], text: string): Variant | undefined {
  const stems = queryStems(text)
  const named = list.filter((v) => isNamed(matchWeight(v.title, (v.words ?? []).join(' '), stems, text)))
  return named.length === 1 ? named[0] : undefined
}

/** Something goes on from a plan: its last step still takes a value or words, or another action takes what it gives. */
function goesOn(plan: Plan, bench: ActionBench): boolean {
  const last = plan[plan.length - 1]
  const a = bench.get(last.do)!
  return missingParam(a, last.with) !== undefined || textParam(a, last.with) !== undefined || (!!a.gives && bench.all.some((x) => !!thenDo(plan, x, bench.get)))
}
/** The words a plan's value goes on as (an example — its answer). */
function fillOf(a: AppAction, given: Plan[number]['with']): string | undefined {
  for (const [name, v] of Object.entries(given)) {
    const words = isFrom(v) ? undefined : valueType(a.takes![name].type).goesOn?.(v)
    if (words !== undefined) return words
  }
  return undefined
}
/** The last step of a plan as a row: done as it is, its variants to pick from, or its value to be asked for. */
export function planRow(plan: Plan, bench: ActionBench, o: { key?: string; place?: string; text?: string } = {}): SearchRow {
  const last = plan[plan.length - 1]
  const a = bench.get(last.do)!
  const missing = missingParam(a, last.with)
  const p = missing === undefined ? undefined : a.takes![missing]
  const variants = p && variantsOf(p)
  const given = Object.keys(last.with).length > 0
  const fill = fillOf(a, last.with)
  const row: SearchRow = {
    key: o.key ?? `plan:${JSON.stringify(plan)}`,
    icon: a.icon,
    title: given || plan.length > 1 ? planLine(plan, bench.get) : a.title,
    // (an answer needs all the room there is)
    hint: fill === undefined ? a.about : '',
    place: o.place ?? '',
    pick: missing === undefined ? { do: 'plan', plan } : { do: 'label' },
    ...(goesOn(plan, bench) ? { label: planLabel(plan, bench.get) } : {}),
    ...(fill === undefined ? {} : { fill }),
    ...(a.verb && missing === undefined ? { verb: a.verb } : {}),
  }
  if (!variants || missing === undefined) return row
  const now = bench.now?.(a.id)
  const choices = variants.map((v): SearchChoice => ({ key: String(v.value), title: v.title, pick: { do: 'plan', plan: withValue(plan, missing, v.value) }, ...(v.cssVar ? { cssVar: v.cssVar } : {}), ...(v.value === now ? { on: true } : {}) }))
  const named = o.text ? variantNamed(variants, o.text) : undefined
  // (the one set is of no use: the next one is offered)
  return { ...row, choices, start: named ? variants.indexOf(named) : (choices.findIndex((c) => c.on) + 1) % choices.length }
}
const alone = (a: AppAction, values: Record<string, ActionValue> = {}): Plan => [{ do: a.id, with: values }]

/** The value a label stands for (a task, a note, an emoji); none — it is not one. */
export function givenOf(l: SearchLabel | undefined): Given | undefined {
  if (!l || l.plan) return undefined
  const { kind, key } = splitThingId(l.id)
  const type = typeOfThing(kind) ?? (isValueType(kind) ? kind : undefined)
  const value = type && valueType(type).read(key)
  return type && value !== undefined ? { type, value } : undefined
}
/** An action found, as a row: given the label's value, if it takes such. */
export function actionRow(id: string, labels: readonly SearchLabel[], bench: ActionBench, o: { key: string; place: string; text: string }): SearchRow | undefined {
  const a = bench.get(id)
  if (!a) return undefined
  const given = givenOf(labels[labels.length - 1])
  const name = given && paramFor(a, given.type)
  return planRow(alone(a, name ? { [name]: given!.value } : {}), bench, o)
}

// ---------- found by the words ----------
/** An action's name and words, taken apart once. */
const TEXTS = new WeakMap<AppAction, CalledText>()
function textOf(a: AppAction): CalledText {
  const t = TEXTS.get(a) ?? calledText(a.title, a.words)
  TEXTS.set(a, t)
  return t
}
/** The actions words name, the best first. */
function actionsNamed(text: string, all: readonly AppAction[]): AppAction[] {
  const stems = queryStems(text)
  const want = normal(text).trim()
  return all
    .map((a, i) => ({ a, i, weight: calledWeight(textOf(a), stems, want) }))
    .filter((x) => isNamed(x.weight))
    .sort((x, y) => y.weight - x.weight || x.i - y.i)
    .map((x) => x.a)
}
const rowsOfPlans = (plans: readonly Plan[], bench: ActionBench): SearchRow[] => plans.slice(0, ROWS_MAX).map((p) => planRow(p, bench))
/** What takes a value: the ones it is needed for, then the ones that may have it. */
function takingIt(g: Given, all: readonly AppAction[]): Plan[] {
  const taking = all.flatMap((a) => {
    const name = paramFor(a, g.type)
    return name ? [{ plan: alone(a, { [name]: g.value }), may: !!a.takes![name].optional }] : []
  })
  return [...taking.filter((t) => !t.may), ...taking.filter((t) => t.may)].map((t) => t.plan)
}

/** A value among the words (an address, a task's key, an emoji): what the other words name, done with it — else all that takes it. */
export function valueGroup(text: string, bench: ActionBench): { group: SearchGroup; first: boolean } | undefined {
  const whole = wholeValue(text)
  if (whole) {
    const rows = rowsOfPlans(takingIt(whole, bench.all), bench)
    return rows.length ? { group: { key: 'value', title: valueType(whole.type).title, rows }, first: true } : undefined
  }
  const s = spotValue(text)
  if (!s) return undefined
  const named = s.rest ? actionsNamed(s.rest, bench.all).map((a) => waysTo(s, a, bench.all)).filter((w) => w.length) : []
  const rows = rowsOfPlans(named.length ? named.reduce<Plan[]>((all, w) => [...all, ...w], []) : takingIt(s, bench.all), bench)
  const type = valueType(s.type)
  // (a thing itself is wanted sooner than what can be done with it)
  return rows.length ? { group: { key: 'value', title: `${type.title}: ${showValue(s.type, s.value)}`, rows }, first: !type.thing || named.length > 0 } : undefined
}
/** What is held to a value (a label of a task, of an emoji) — what can be done with it. */
export function givenGroup(labels: readonly SearchLabel[], text: string, bench: ActionBench): SearchGroup | undefined {
  const g = givenOf(labels[labels.length - 1])
  const all = text.trim() ? actionsNamed(text, bench.all) : bench.all
  const rows = g ? rowsOfPlans(takingIt(g, all), bench) : []
  return rows.length ? { key: 'given', title: 'Действия', rows } : undefined
}

/** The value words give an action: its first needed one, else one of its own kind (a day, an address), else its text. */
function fitted(a: AppAction, words: string): Record<string, ActionValue> | undefined {
  const need = missingParam(a, {})
  const takes = Object.entries(a.takes ?? {})
  const order = need ? [need] : [...takes.filter(([, p]) => p.type !== 'text').map(([n]) => n), textParam(a) ?? '']
  for (const name of order) {
    const p = a.takes?.[name]
    if (!p || valueType(p.type).picked) continue
    const variants = variantsOf(p)
    const value = variants ? variantNamed(variants, words)?.value : readValue(p, words)
    if (value !== undefined) return { [name]: value }
  }
  return undefined
}
/**
 * «Новая заметка План», «тема тёмная»: an action's name and right after it — its value. `exact` — called by its title or
 * a whole phrase; `loose` — by one word many share («создать План»; not «создать задачу»: that is a name itself): under everything else, no ready components.
 */
export function spokenGroups(text: string, bench: ActionBench): { exact?: SearchGroup; loose?: SearchGroup } {
  const said = text.trim()
  const low = normal(said)
  const exact: Plan[] = []
  const loose: Plan[] = []
  for (const a of bench.all) {
    const phrase = [a.title, ...a.words].filter((w) => low.startsWith(`${normal(w)} `)).sort((x, y) => y.length - x.length)[0]
    if (!phrase) continue
    const values = fitted(a, said.slice(phrase.length).trim())
    if (!values) continue
    const whole = phrase === a.title || /\s/.test(phrase)
    if (whole) exact.push(alone(a, values))
    else if (!a.ready) loose.push(alone(a, values))
  }
  const isName = loose.length > 0 && actionsNamed(said, bench.all).length > 0
  return {
    ...(exact.length ? { exact: { key: 'spoken', title: 'Действия', rows: rowsOfPlans(exact, bench) } } : {}),
    ...(loose.length && !isName ? { loose: { key: 'loose', title: 'С этими словами', rows: rowsOfPlans(loose, bench) } } : {}),
  }
}

// ---------- a chain put together step by step ----------
/** What the chain's last step still needs. */
export interface PlanAsk {
  name: string
  type: string
  title: string
}
export function planAsk(plan: Plan, bench: ActionBench): PlanAsk | undefined {
  const last = plan[plan.length - 1]
  const a = bench.get(last.do)
  const name = a && missingParam(a, last.with)
  return a && name ? { name, type: a.takes![name].type, title: a.takes![name].title } : undefined
}
/** What the line asks for (its field's hint). */
export function askTitle(plan: Plan, bench: ActionBench): string {
  const last = plan[plan.length - 1]
  const a = bench.get(last.do)
  const p = a?.takes?.[missingParam(a, last.with) ?? textParam(a, last.with) ?? '']
  const unit = p?.unit ? ` ${p.unit}` : ''
  const limits = p?.min === undefined ? '' : `, ${p.min}–${p.max}${unit}`
  const now = p?.min === undefined ? undefined : bench.now?.(last.do)
  return p ? `${p.title.charAt(0).toUpperCase()}${p.title.slice(1)}${limits}${now === undefined ? '' : ` (сейчас ${now})`}` : 'Что дальше'
}
/** The chain with the value picked for what it needs. */
export const filledRow = (plan: Plan, ask: PlanAsk, value: ActionValue, bench: ActionBench): Pick<SearchRow, 'pick' | 'label'> => {
  const { pick, label } = planRow(withValue(plan, ask.name, value), bench)
  return { pick, ...(label ? { label } : {}) }
}
/** The chain's rows for what is typed: its value given; done as it stands; what may go next. */
export function planGroups(plan: Plan, text: string, bench: ActionBench): SearchGroup[] {
  const last = plan[plan.length - 1]
  const a = bench.get(last.do)
  if (!a) return []
  const words = text.trim()
  const ask = planAsk(plan, bench)
  if (ask) {
    const p = a.takes![ask.name]
    const variants = variantsOf(p)
    const stems = queryStems(words)
    if (variants) {
      const rows = variants.filter((v) => !words || isNamed(matchWeight(v.title, (v.words ?? []).join(' '), stems, words))).map((v) => ({ ...planRow(withValue(plan, ask.name, v.value), bench), title: v.title, hint: '' }))
      return rows.length ? [{ key: 'ask', title: p.title, rows }] : []
    }
    const value = words && !valueType(p.type).picked ? readValue(p, words) : undefined
    return value === undefined ? [] : [{ key: 'ask', title: p.title, rows: [planRow(withValue(plan, ask.name, value), bench)] }]
  }
  const next = (words ? actionsNamed(words, bench.all) : bench.all).map((x) => thenDo(plan, x, bench.get)).filter((x): x is Plan => !!x)
  const nextRows = next.slice(0, ROWS_MAX).map((x) => ({ ...planRow(x, bench), title: bench.get(x[x.length - 1].do)!.title }))
  const name = words ? textParam(a, last.with) : undefined
  const run = !words || !nextRows.length || name ? [{ ...planRow(name ? withValue(plan, name, words) : plan, bench), hint: a.about }] : []
  return [...(run.length ? [{ key: 'run', title: 'Выполнить', rows: run }] : []), ...(nextRows.length ? [{ key: 'next', title: 'Дальше', rows: nextRows }] : [])]
}
/** A chain that may do harm, before it is done: said whole, done by one more press. */
export const sureGroup = (plan: Plan, bench: ActionBench): SearchGroup => ({
  key: 'sure',
  title: 'Точно выполнить?',
  rows: [{ key: 'sure', icon: 'alertTriangle', title: planLine(plan, bench.get), hint: plan.map((s) => bench.get(s.do)?.about).join('; '), place: '', pick: { do: 'plan', plan, sure: true } }],
})
