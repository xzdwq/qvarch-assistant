import type { HttpResponse } from './http'
import { fill } from './httpFill'

/**
 * The checks of an answer without code: what is looked at (the status, the time, a header, a JSON field, the text), how
 * it is compared, with what. Made in the window, run where the request runs.
 */
export const HTTP_CHECK_WHATS = ['status', 'time', 'header', 'json', 'body'] as const
export type HttpCheckWhat = (typeof HTTP_CHECK_WHATS)[number]
export const HTTP_CHECK_OPS = ['is', 'isNot', 'eq', 'ne', 'contains', 'lacks', 'matches', 'lt', 'gt', 'exists', 'absent'] as const
export type HttpCheckOp = (typeof HTTP_CHECK_OPS)[number]
export interface HttpCheck {
  on: boolean
  what: HttpCheckWhat
  /** The header's name / the field's path (`data.items[0].id`). */
  path: string
  op: HttpCheckOp
  value: string
}
/** A check's outcome: what it was, in words, and what was there when it did not hold. */
export interface HttpCheckResult {
  label: string
  ok: boolean
  got?: string
}

/** Whether a status is one of those named: `200`, `2xx`, `200-204`, several by a comma. */
export function statusIn(spec: string, status: number): boolean {
  return spec
    .split(/[\s,;]+/)
    .filter(Boolean)
    .some((p) => {
      const cls = /^([1-5])xx$/i.exec(p)
      if (cls) return Math.floor(status / 100) === Number(cls[1])
      const range = /^(\d{3})(?:-(\d{3}))?$/.exec(p)
      return !!range && status >= Number(range[1]) && status <= Number(range[2] ?? range[1])
    })
}

/** A value inside JSON by its path; undefined — not there. */
export function jsonAt(root: unknown, path: string): unknown {
  let at = root
  for (const m of path.trim().replace(/^\$/, '').matchAll(/\[\s*(?:"([^"]*)"|'([^']*)'|(\d+))\s*\]|([^.[\]]+)/g)) {
    const key = m[1] ?? m[2] ?? m[3] ?? m[4].trim()
    if (at === null || typeof at !== 'object' || !Object.hasOwn(at, key)) return undefined
    at = (at as Record<string, unknown>)[key]
  }
  return at
}

const textOf = (v: unknown): string => (typeof v === 'string' ? v : (JSON.stringify(v) ?? ''))
const same = (got: unknown, want: string): boolean => textOf(got) === want || (typeof got === 'number' && want.trim() !== '' && got === Number(want))
/** A comparison with a number: not a number on either side — it does not hold. */
const number = (test: (a: number, b: number) => boolean) => (got: unknown, want: string) => {
  const a = typeof got === 'string' && !got.trim() ? NaN : Number(got)
  const b = want.trim() ? Number(want) : NaN
  return Number.isFinite(a) && Number.isFinite(b) && test(a, b)
}
/** How a pattern is tried (the caller may put a time limit on it). */
export type PatternTest = (pattern: string, text: string) => boolean
const plainTest: PatternTest = (pattern, text) => new RegExp(pattern).test(text)

interface OpRule {
  label: string
  /** Asks for a value to compare with. */
  needsValue: boolean
  /** Holds for what is not there at all. */
  whenMissing?: boolean
  test: (got: unknown, want: string, pattern: PatternTest) => boolean
}
export const HTTP_CHECK_OP: Record<HttpCheckOp, OpRule> = {
  is: { label: 'равен', needsValue: true, test: (got, want) => statusIn(want, Number(got)) },
  isNot: { label: 'не равен', needsValue: true, test: (got, want) => !statusIn(want, Number(got)) },
  eq: { label: 'равно', needsValue: true, test: same },
  ne: { label: 'не равно', needsValue: true, whenMissing: true, test: (got, want) => !same(got, want) },
  contains: { label: 'содержит', needsValue: true, test: (got, want) => textOf(got).includes(want) },
  lacks: { label: 'не содержит', needsValue: true, whenMissing: true, test: (got, want) => !textOf(got).includes(want) },
  matches: { label: 'подходит под regexp', needsValue: true, test: (got, want, pattern) => pattern(want, textOf(got)) },
  lt: { label: 'меньше', needsValue: true, test: number((a, b) => a < b) },
  gt: { label: 'больше', needsValue: true, test: number((a, b) => a > b) },
  exists: { label: 'есть', needsValue: false, test: () => true },
  absent: { label: 'нет', needsValue: false, whenMissing: true, test: () => false },
}

interface WhatRule {
  label: string
  /** What its path is (undefined — it has none). */
  path?: string
  valueHint: string
  /** What it can be compared by (the first — a new check's). */
  ops: readonly HttpCheckOp[]
  /** What the answer has there; undefined — nothing. */
  read: (r: HttpResponse, path: string) => unknown
}
const TEXT_OPS = ['eq', 'ne', 'contains', 'lacks', 'matches'] as const
export const HTTP_CHECK_WHAT: Record<HttpCheckWhat, WhatRule> = {
  status: { label: 'Статус', valueHint: '200, 2xx, 200-204', ops: ['is', 'isNot'], read: (r) => r.status },
  time: { label: 'Время, мс', valueHint: '1000', ops: ['lt', 'gt'], read: (r) => r.time },
  header: { label: 'Заголовок', path: 'имя', valueHint: 'значение · {{переменная}}', ops: [...TEXT_OPS, 'exists', 'absent'], read: (r, path) => r.headers.find(([k]) => k.toLowerCase() === path.trim().toLowerCase())?.[1] },
  json: { label: 'Поле JSON', path: 'data.items[0].id', valueHint: 'значение · {{переменная}}', ops: [...TEXT_OPS, 'lt', 'gt', 'exists', 'absent'], read: (r, path) => jsonAt(JSON.parse(r.body), path) },
  body: { label: 'Тело', valueHint: 'текст', ops: ['contains', 'lacks', 'matches'], read: (r) => r.body },
}

export const newCheck = (what: HttpCheckWhat = 'status'): HttpCheck => ({ on: true, what, path: '', op: HTTP_CHECK_WHAT[what].ops[0], value: what === 'status' ? '200' : '' })
/** Another thing looked at: the comparison kept when that thing has it, the value — when it stays meaningful. */
export function setCheckWhat(c: HttpCheck, what: HttpCheckWhat): void {
  const next = newCheck(what)
  const keeps = HTTP_CHECK_WHAT[what].ops.includes(c.op)
  Object.assign(c, { what, op: keeps ? c.op : next.op, value: keeps ? c.value : next.value })
}
/** A check in words: «Статус равен 200». */
export function checkLabel(c: HttpCheck, vars: Record<string, string> = {}): string {
  const what = HTTP_CHECK_WHAT[c.what]
  const op = HTTP_CHECK_OP[c.op]
  return [what.label, what.path ? fill(c.path, vars) || '…' : '', op.label, op.needsValue ? fill(c.value, vars) || '…' : ''].filter(Boolean).join(' ')
}

const GOT_MAX = 200
/** The checks that are on, over an answer; a check that cannot be made (not JSON, a wrong pattern) does not hold. */
export function runChecks(checks: readonly HttpCheck[] | undefined, r: HttpResponse, vars: Record<string, string>, pattern: PatternTest = plainTest): HttpCheckResult[] {
  return (checks ?? [])
    .filter((c) => c.on)
    .map((c) => {
      const label = checkLabel(c, vars)
      const op = HTTP_CHECK_OP[c.op]
      try {
        const got = HTTP_CHECK_WHAT[c.what].read(r, fill(c.path, vars))
        const ok = got === undefined ? !!op.whenMissing : op.test(got, fill(c.value, vars), pattern)
        return ok ? { label, ok } : { label, ok, got: got === undefined ? 'нет такого' : textOf(got).slice(0, GOT_MAX) }
      } catch (e) {
        return { label, ok: false, got: e instanceof SyntaxError && c.what === 'json' ? 'ответ — не JSON' : e instanceof Error ? e.message : String(e) }
      }
    })
}
