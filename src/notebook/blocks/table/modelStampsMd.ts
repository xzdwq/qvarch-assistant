/**
 * The rows' dates in the table's settings comment: `stamps=` — each row's «created.updated» in minutes (base 36; the same
 * twice — once; not known — «-»; a run of the same — `*N`), `keys=` — two letters of each row's text. By the keys the
 * dates find their rows again when the table was edited outside the app: rows put or deleted there do not shift them.
 */
import { textHash, type TableModel } from './model'
import { isHiddenColumn } from './modelColumns'
import { isStampColumn, rowStamps, stampColumn, type RowStamp } from './modelStamps'

const NONE = '-'
const KEY_LEN = 2
const MINUTE = 60_000

function minutes(text: string | undefined): string {
  const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)$/.exec(text ?? '')
  if (!m) return NONE
  const [y, mo, d, h, mi] = m.slice(1).map(Number)
  return (Date.UTC(y, mo - 1, d, h, mi) / MINUTE).toString(36)
}
function textOf(code: string): string | undefined {
  if (!/^[0-9a-z]{1,8}$/.test(code)) return undefined
  const at = new Date(parseInt(code, 36) * MINUTE)
  return Number.isNaN(at.getTime()) || at.getUTCFullYear() > 9999 ? undefined : at.toISOString().slice(0, 16).replace('T', ' ')
}
/** A row in two letters (its dates and the hidden cells left out). */
const rowKey = (t: TableModel, row: readonly string[]): string =>
  textHash(JSON.stringify(row.filter((_, c) => !isStampColumn(t, c) && !isHiddenColumn(t, c)).map((x) => x.replace(/\r\n?/g, '\n').trim())))
    .slice(-KEY_LEN)
    .padStart(KEY_LEN, '0')

/** The settings' words (none — nothing known but what the columns show). */
export function stampsMd(t: TableModel): string[] {
  if (!t.stamps?.length) return []
  const shown = { created: stampColumn(t, 'created') !== undefined, updated: stampColumn(t, 'updated') !== undefined }
  const codes = rowStamps(t).map((s) => {
    const c = shown.created ? NONE : minutes(s.created)
    const u = shown.updated ? NONE : minutes(s.updated)
    return c === u ? c : `${c}.${u}`
  })
  if (codes.every((x) => x === NONE)) return []
  const runs: Array<{ code: string; n: number }> = []
  for (const code of codes) {
    const last = runs.at(-1)
    if (last?.code === code) last.n++
    else runs.push({ code, n: 1 })
  }
  return [`stamps=${runs.map((x) => (x.n > 1 ? `${x.code}*${x.n}` : x.code)).join(',')}`, `keys=${t.rows.map((r) => rowKey(t, r)).join('')}`]
}

/** The words read: each row's dates found by its key. */
export function parseStamps(t: TableModel, stamps: string, keys: string): RowStamp[] {
  const old: RowStamp[] = []
  const max = keys.length / KEY_LEN
  for (const run of stamps.split(',')) {
    const [code, n] = run.split('*')
    const [created, updated = created] = code.split('.')
    for (let i = Math.max(1, Number(n) || 1); i > 0 && old.length < max; i--) old.push({ created: textOf(created), updated: textOf(updated) })
  }
  const was = old.map((_, i) => keys.slice(i * KEY_LEN, (i + 1) * KEY_LEN))
  return matchRows(was, t.rows.map((r) => rowKey(t, r))).map((i) => (i === undefined ? {} : { ...old[i] }))
}
/** For each row now — which old one it is: the same start and end, then the same text, then (as many left) edited in place. */
function matchRows(was: readonly string[], now: readonly string[]): Array<number | undefined> {
  const out: Array<number | undefined> = Array(now.length).fill(undefined)
  const short = Math.min(was.length, now.length)
  let from = 0
  while (from < short && was[from] === now[from]) (out[from] = from), from++
  let tail = 0
  while (tail < short - from && was[was.length - 1 - tail] === now[now.length - 1 - tail]) (out[now.length - 1 - tail] = was.length - 1 - tail), tail++
  const free = new Map<string, number[]>()
  for (let i = from; i < was.length - tail; i++) free.set(was[i], [...(free.get(was[i]) ?? []), i])
  const left: number[] = []
  for (let i = from; i < now.length - tail; i++) {
    out[i] = free.get(now[i])?.shift()
    if (out[i] === undefined) left.push(i)
  }
  const unused = [...free.values()].flat().sort((a, b) => a - b)
  if (unused.length === left.length) left.forEach((r, i) => (out[r] = unused[i]))
  return out
}
