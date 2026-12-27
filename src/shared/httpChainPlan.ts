import { DEFAULT_STOP_ON, stopReason, type HttpFolder, type HttpRunResult } from './http'

/**
 * A folder's run: its requests in order, for every row of a data table (CSV or JSON) when it has one, a step tried
 * again when it fails; what failed — run again alone.
 */

/** How a folder is run (beside `stopOn`): kept in the folder. */
export interface HttpChainRun {
  /** The table: CSV with a line of names, or a JSON list of objects. */
  data?: string
  /** The table is used. */
  dataOn?: boolean
  /** A stop ends only its row: the next ones go on. */
  rowsGoOn?: boolean
  /** How many times more a failed step is tried. */
  retries?: number
  /** Seconds between the tries. */
  retryWait?: number
  /** What is tried again (as `stopOn`). */
  retryOn?: string
}
export const CHAIN_LIMITS = { rows: 1000, retries: 20, waitSec: 300 } as const
/** Tried again by default: no answer, «too many requests», the server's own failures. */
export const DEFAULT_RETRY_ON = 'error, 429, 5xx'

export type DataRow = Record<string, string>
export interface ChainPlan {
  ids: string[]
  stopOn: string
  /** The table's rows (none — one pass with no values of its own). */
  rows?: DataRow[]
  rowsGoOn?: boolean
  retry?: { times: number; waitSec: number; on: string }
  /** The rows to run (their numbers from 0); none — all. */
  onlyRows?: number[]
}
/** A step as it ended (its last try). */
export interface ChainStep {
  row: number
  /** The step's place in the plan's `ids`. */
  index: number
  id: string
  tries: number
  out: HttpRunResult
}
export interface ChainEnd {
  stopped?: string
  /** It has not begun: changing requests in a protected environment want a yes. */
  needsYes?: string
}

const within = (v: unknown, max: number): number => Math.max(0, Math.min(max, Math.round(Number(v)) || 0))

/** The folder's plan over the requests given; the table that cannot be read — thrown. */
export function chainPlan(folder: Pick<HttpFolder, 'stopOn' | 'run'>, ids: string[]): ChainPlan {
  const r = folder.run ?? {}
  const plan: ChainPlan = { ids, stopOn: folder.stopOn ?? DEFAULT_STOP_ON }
  const times = within(r.retries, CHAIN_LIMITS.retries)
  if (times) plan.retry = { times, waitSec: within(r.retryWait, CHAIN_LIMITS.waitSec), on: r.retryOn ?? DEFAULT_RETRY_ON }
  if (r.dataOn && r.data?.trim()) {
    plan.rows = parseRows(r.data).rows
    plan.rowsGoOn = !!r.rowsGoOn
  }
  return plan
}

const asText = (v: unknown): string => (v === null || v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v))

/** The table read: a JSON list of objects, else CSV (`,` `;` or a tab — by its first line). */
export function parseRows(text: string): { names: string[]; rows: DataRow[] } {
  const got = /^\s*\[/.test(text) ? jsonRows(text) : csvRows(text)
  if (!got.rows.length) throw new Error('В таблице данных нет ни одной строки со значениями')
  if (got.rows.length > CHAIN_LIMITS.rows) throw new Error(`В таблице данных ${got.rows.length} строк, а за прогон — не больше ${CHAIN_LIMITS.rows}`)
  return got
}
function jsonRows(text: string): { names: string[]; rows: DataRow[] } {
  let list: unknown
  try {
    list = JSON.parse(text)
  } catch (e) {
    throw new Error(`Таблица данных — не JSON: ${e instanceof Error ? e.message : String(e)}`)
  }
  if (!Array.isArray(list) || list.some((x) => !x || typeof x !== 'object' || Array.isArray(x))) throw new Error('Таблица данных в JSON — это список объектов: [{"id": 1}, {"id": 2}]')
  const rows = (list as Array<Record<string, unknown>>).map((o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, asText(v)])))
  return { names: [...new Set(rows.flatMap((r) => Object.keys(r)))], rows }
}
const SEPARATORS = [',', ';', '\t'] as const
function csvRows(text: string): { names: string[]; rows: DataRow[] } {
  const clean = text.replace(/^\uFEFF/, '')
  const head = clean.trimStart().split(/\r?\n/, 1)[0]
  const sep = [...SEPARATORS].sort((a, b) => head.split(b).length - head.split(a).length)[0]
  const [names = [], ...lines] = csvCells(clean, sep).filter((cells) => cells.some((c) => c.trim()))
  const keys = names.map((n) => n.trim())
  if (keys.some((k) => !k)) throw new Error('В первой строке таблицы — имена переменных, пустых быть не должно')
  return { names: keys, rows: lines.map((cells) => Object.fromEntries(keys.map((k, i) => [k, cells[i] ?? '']))) }
}
/** CSV cells: a quoted one may hold the separator, a line break, a doubled quote. */
function csvCells(text: string, sep: string): string[][] {
  const out: string[][] = [[]]
  let cell = ''
  let quoted = false
  const endCell = () => (out.at(-1)!.push(cell), (cell = ''))
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') (cell += '"'), i++
      else quoted = false
    } else if (c === '"' && !cell.trim()) (quoted = true), (cell = '')
    else if (c === sep) endCell()
    else if (c === '\n') endCell(), out.push([])
    else if (c !== '\r') cell += c
  }
  endCell()
  return out
}

/** A row in a word: its first values. */
export const rowLabel = (row: DataRow | undefined): string => Object.values(row ?? {}).filter(Boolean).slice(0, 3).join(' · ')

/** A step went wrong: no answer, a script's error, a 4xx / 5xx, a check that did not hold. */
export const stepFailed = (out: HttpRunResult): boolean => !!stopReason(`${DEFAULT_STOP_ON}, check`, out)

/** What a step leaves in a run's list (a thousand answers are not held in memory). */
export interface StepMark {
  row: number
  id: string
  status?: number
  time?: number
  tries: number
  /** Its checks held, of all («2/3»). */
  checks?: string
  /** Why it is a failed one. */
  failed?: string
}
export const stepMark = (s: ChainStep): StepMark => ({ row: s.row, id: s.id, status: s.out.response?.status, time: s.out.response?.time, tries: s.tries, ...(s.out.checks?.length ? { checks: `${s.out.checks.filter((c) => c.ok).length}/${s.out.checks.length}` } : {}), ...(stepFailed(s.out) ? { failed: stopReason(`${DEFAULT_STOP_ON}, check`, s.out) } : {}) })

/**
 * The failed ones to run again: of a table — their rows whole (a step needs what the ones before it in the row set);
 * without a table — the failed requests. Nothing failed — undefined.
 */
export function failedPlan(plan: ChainPlan, steps: readonly StepMark[]): ChainPlan | undefined {
  const failed = steps.filter((s) => s.failed)
  if (!failed.length) return undefined
  if (plan.rows) return { ...plan, onlyRows: [...new Set(failed.map((s) => s.row))].sort((a, b) => a - b) }
  const ids = new Set(failed.map((s) => s.id))
  return { ...plan, ids: plan.ids.filter((id) => ids.has(id)) }
}
