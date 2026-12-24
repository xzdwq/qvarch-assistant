import { JIRA_KEY, type TaskRef } from '../jira'
import { clockText } from '../timeText'
import { dayKey, MINUTE } from '../timeline'
import { parseDayKey, parseDayTime } from '../tracker/aiBlocks'
import type { Ms } from '../types'

/**
 * A window of fields an extension shows (`ext.app.ui.form`): what it asked for, checked; the values the fields start
 * with; what keeps «ОК» from being pressed. Each kind of field is one entry of FIELD_KINDS.
 */

export const FORM_FIELD_TYPES = ['text', 'textarea', 'number', 'duration', 'date', 'time', 'select', 'checkbox', 'task', 'kind', 'folder'] as const
export type FormFieldType = (typeof FORM_FIELD_TYPES)[number]
export interface FormOption {
  value: string
  label: string
}
export interface FormField {
  id: string
  type: FormFieldType
  label: string
  /** What it starts with (of its kind: FIELD_KINDS). */
  value: unknown
  required: boolean
  hint: string
  options: FormOption[]
  /** It counts only while each of these fields (above it) has one of these values. */
  when: FormCondition[]
  /** What it is while it does not count. */
  whenNot: WhenNot
}
/** How a field that does not count now looks. */
export const WHEN_NOT = ['hide', 'disable'] as const
export type WhenNot = (typeof WHEN_NOT)[number]
interface FormCondition {
  field: string
  is: string[]
}
export interface FormSpec {
  /** The event it is of: the same one is not asked about twice at once ('' — each form is its own). */
  id: string
  title: string
  text: string
  ok: string
  fields: FormField[]
}
export type FormValues = Record<string, unknown>

const FIELDS_MAX = 30
/** The shortest duration, minutes. */
export const DURATION_MIN = 5
const START_STEP = 5 * MINUTE

const said = (v: unknown, max: number): string => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, max) : '')
const numberOf = (v: unknown): number | null => (v !== null && v !== '' && typeof v !== 'boolean' && Number.isFinite(Number(v)) ? Number(v) : null)
/** What `read` gives, or `none` when it does not take the value. */
const readOr = <T>(read: () => T, none: T): T => {
  try {
    return read()
  } catch {
    return none
  }
}
/** A task as given: its key alone or with its title; anything else — none. */
export function taskRefOf(v: unknown): TaskRef | null {
  const o = v && typeof v === 'object' ? (v as { key?: unknown; summary?: unknown }) : { key: v, summary: undefined }
  const key = said(o.key, 50).trim().toUpperCase()
  return JIRA_KEY.test(key) ? { key, summary: said(o.summary, 500).trim() } : null
}

/** A time as typed («9», «9:30», «9.30», «930») as HH:MM; anything else — none. */
export function clockOf(text: string): string | undefined {
  const m = /^(\d{1,2})(?:[:.\-\s]?(\d{2}))?$/.exec(text.trim())
  const [h, min] = m ? [Number(m[1]), Number(m[2] ?? 0)] : [NaN, NaN]
  return h < 24 && min < 60 ? `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}` : undefined
}

interface FieldKind {
  /** Its first value by what was given. */
  start(v: unknown, f: { options: FormOption[] }, now: Ms): unknown
  empty(v: unknown): boolean
  /** Why a value that is there will not do. */
  wrong?(v: unknown): string | undefined
  /** What it shows while it does not count (none — what it has). */
  idle?: unknown
}
const TEXT: FieldKind = { start: (v) => said(v, 100_000), empty: (v) => !String(v ?? '').trim() }
const isNull = (v: unknown) => v === null || v === undefined
const FIELD_KINDS: Record<FormFieldType, FieldKind> = {
  text: TEXT,
  textarea: TEXT,
  number: { start: numberOf, empty: isNull, wrong: (v) => (Number.isFinite(v) ? undefined : 'Нужно число') },
  duration: { start: numberOf, empty: isNull, wrong: (v) => (Number(v) < DURATION_MIN ? `Не меньше ${DURATION_MIN} минут` : undefined) },
  date: { start: (v, _f, now) => readOr(() => parseDayKey(said(v, 20)), dayKey(now)), empty: (v) => !v },
  time: { start: (v, _f, now) => readOr(() => clockText(parseDayTime(dayKey(now), said(v, 10))), clockText(Math.floor(now / START_STEP) * START_STEP)), empty: (v) => !v, wrong: (v) => (clockOf(String(v)) === v ? undefined : 'Время — ЧЧ:ММ') },
  select: { start: (v, f) => (f.options.some((o) => o.value === said(v, 1000)) ? said(v, 1000) : f.options[0].value), empty: (v) => !v },
  checkbox: { start: (v) => !!v, empty: (v) => !v, idle: false },
  task: { start: taskRefOf, empty: (v) => !v },
  kind: { start: (v) => said(v, 100) || 'task', empty: (v) => !v },
  // (the root of the notebook is a folder too)
  folder: { start: (v) => said(v, 1000).replace(/^\/+|\/+$/g, ''), empty: () => false },
}
const isFieldType = (t: unknown): t is FormFieldType => (FORM_FIELD_TYPES as readonly unknown[]).includes(t)

const optionsOf = (raw: unknown): FormOption[] =>
  (Array.isArray(raw) ? raw : []).slice(0, 500).flatMap((o: unknown) => {
    const x = o && typeof o === 'object' ? (o as Record<string, unknown>) : { value: o }
    const value = said(x.value, 1000)
    return value ? [{ value, label: said(x.label, 200) || value }] : []
  })

/** A value as a condition compares it (a task — its key; none — never equal). */
const comparedOf = (v: unknown): string | null => (isNull(v) ? null : typeof v === 'object' ? said((v as { key?: unknown }).key, 1000) : String(v))
/** What a field waits for (`{ field: value | [values] }`); `above` — the fields it may look at (so no two wait for each other). */
function conditionsOf(id: string, raw: unknown, above: ReadonlySet<string>): FormCondition[] {
  if (isNull(raw)) return []
  const wrong = (why: string) => new Error(`ui.form: у поля «${id}» when — ${why}`)
  if (typeof raw !== 'object' || Array.isArray(raw)) throw wrong('{ id поля: значение или [значения] }')
  return Object.entries(raw as Record<string, unknown>).map(([field, v]) => {
    if (!above.has(field)) throw wrong(`поля «${field}» нет выше него`)
    const is = (Array.isArray(v) ? v : [v]).flatMap((x) => comparedOf(x) ?? [])
    if (!is.length) throw wrong(`для «${field}» не указано значение`)
    return { field, is }
  })
}

function fieldOf(raw: unknown, now: Ms, above: ReadonlySet<string>): FormField {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const id = said(r.id, 100)
  if (!id) throw new Error('ui.form: у поля нет id')
  if (!isFieldType(r.type)) throw new Error(`ui.form: у поля «${id}» type — одно из: ${FORM_FIELD_TYPES.join(', ')}`)
  const options = optionsOf(r.options)
  if (r.type === 'select' && !options.length) throw new Error(`ui.form: полю «${id}» нужны options`)
  return { id, type: r.type, label: said(r.label, 200) || id, value: FIELD_KINDS[r.type].start(r.value, { options }, now), required: r.required === true, hint: said(r.hint, 300), options, when: conditionsOf(id, r.when, above), whenNot: WHEN_NOT.find((w) => w === r.whenNot) ?? 'hide' }
}

/** A form as an extension asked for it, checked (what cannot be shown — an error to its code). */
export function formSpec(raw: unknown, now: Ms = Date.now()): FormSpec {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const title = said(r.title, 200).replace(/\s+/g, ' ').trim()
  if (!title) throw new Error('ui.form: нужен title')
  const list = Array.isArray(r.fields) ? r.fields : []
  if (list.length > FIELDS_MAX) throw new Error(`ui.form: полей не больше ${FIELDS_MAX}`)
  const above = new Set<string>()
  const fields = list.map((raw) => {
    const f = fieldOf(raw, now, above)
    if (above.has(f.id)) throw new Error(`ui.form: поле «${f.id}» указано дважды`)
    above.add(f.id)
    return f
  })
  return { id: said(r.id, 200), title, text: said(r.text, 5000), ok: said(r.ok, 60) || 'ОК', fields }
}

/** The values the fields start with. */
export const formValues = (s: FormSpec): FormValues => Object.fromEntries(s.fields.map((f) => [f.id, f.value]))

/** The fields that count now: what each waits for is so (a field that does not count itself satisfies nobody). */
export function activeFields(s: FormSpec, values: FormValues): Set<string> {
  const on = new Set<string>()
  const met = (c: FormCondition) => on.has(c.field) && c.is.includes(comparedOf(values[c.field]) ?? '\0')
  for (const f of s.fields) if (f.when.every(met)) on.add(f.id)
  return on
}
/** What a field shows: its value, or its idle look while it does not count. */
export function shownValue(f: FormField, value: unknown, active: boolean): unknown {
  const kind = FIELD_KINDS[f.type]
  return active || kind.idle === undefined ? value : kind.idle
}
/** The form's answer: the values of the fields that count, null for the others. */
export function formResult(s: FormSpec, values: FormValues): FormValues {
  const on = activeFields(s, values)
  return Object.fromEntries(s.fields.map((f) => [f.id, on.has(f.id) ? values[f.id] : null]))
}

/** Why the form cannot be accepted, by field (nothing — it can). */
export function formErrors(s: FormSpec, values: FormValues): Record<string, string> {
  const out: Record<string, string> = {}
  const on = activeFields(s, values)
  for (const f of s.fields) {
    if (!on.has(f.id)) continue
    const kind = FIELD_KINDS[f.type]
    const v = values[f.id]
    const why = kind.empty(v) ? (f.required ? 'Заполните поле' : undefined) : kind.wrong?.(v)
    if (why) out[f.id] = why
  }
  return out
}
