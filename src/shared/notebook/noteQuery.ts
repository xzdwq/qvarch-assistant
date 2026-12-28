import type { VaultNode } from '../vault'
import { dayKey, shiftDay } from '../timeline'
import { propText, type PropValue } from './noteProps'

/**
 * A collection (```notes): the notes picked by their folder, tags and properties, sorted, shown as a table, a list or
 * a board by one property. Written in the block as lines:
 *   folder: Проекты · tag: работа, срочно · where: status != готово · where: due <= today+7
 *   sort: -due · columns: status, owner, due · view: board · group: status · limit: 50
 * A note's own facts are `file.name`, `file.folder`, `file.modified`, `file.created`.
 */

/** A note as collections see it. */
export interface QueryNote {
  path: string
  name: string
  mtime: number
  ctime: number
  props: Record<string, PropValue>
  /** Its tags, lower case. */
  tags: string[]
}

/** The comparisons (longer signs first: `<=` before `<`). */
export const QUERY_OPS = ['!=', '<=', '>=', '=', '<', '>', '~'] as const
export type QueryOp = (typeof QUERY_OPS)[number]
export const QUERY_VIEWS = ['table', 'list', 'board'] as const
export type QueryView = (typeof QUERY_VIEWS)[number]
export const QUERY_VIEW_TITLES: Record<QueryView, string> = { table: 'Таблица', list: 'Список', board: 'Доска' }

/** A condition: a property compared with a value; no sign — the property has a value. */
export interface QueryRule {
  key: string
  op?: QueryOp
  value?: string
}
export interface NoteQuery {
  folder?: string
  tags: string[]
  where: QueryRule[]
  sort: Array<{ key: string; desc: boolean }>
  columns: string[]
  view: QueryView
  /** The board's columns: this property's values. */
  group?: string
  limit?: number
  /** How tall it is shown, px — as its edge was dragged. */
  height?: number
}

/** A note's own facts, by their key. */
export const NOTE_FIELDS: Record<string, (n: QueryNote) => PropValue> = {
  'file.name': (n) => n.name,
  'file.folder': (n) => n.path.split('/').slice(0, -1).join('/'),
  'file.modified': (n) => dayKey(n.mtime),
  'file.created': (n) => dayKey(n.ctime),
}
/** A property's (or a note's fact's) value in a note. */
export const fieldOf = (n: QueryNote, key: string): PropValue | undefined => (Object.hasOwn(NOTE_FIELDS, key) ? NOTE_FIELDS[key](n) : Object.hasOwn(n.props, key) ? n.props[key] : undefined)

const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean)
const RULE = /^([^\s=!<>~]+)\s*(?:(!=|<=|>=|=|<|>|~)\s*(.*))?$/

/** The block's text as a collection (unknown lines skipped). */
export function parseQuery(body: string): NoteQuery {
  const q: NoteQuery = { tags: [], where: [], sort: [], columns: [], view: 'table' }
  for (const line of body.split('\n')) {
    const m = /^\s*([\w.]+)\s*:\s*(.*?)\s*$/.exec(line)
    if (!m) continue
    const [, k, v] = m
    switch (k.toLowerCase()) {
      case 'folder':
        q.folder = v.replace(/^\/+|\/+$/g, '') || undefined
        break
      case 'tag':
      case 'tags':
        q.tags.push(...list(v).map((t) => t.replace(/^#/, '').toLowerCase()))
        break
      case 'where': {
        const r = RULE.exec(v)
        if (r) q.where.push({ key: r[1], ...(r[2] ? { op: r[2] as QueryOp, value: (r[3] ?? '').trim() } : {}) })
        break
      }
      case 'sort':
        q.sort.push(...list(v).map((s) => ({ key: s.replace(/^-/, ''), desc: s.startsWith('-') })))
        break
      case 'columns':
        q.columns = list(v)
        break
      case 'view':
        q.view = QUERY_VIEWS.find((x) => x === v.toLowerCase()) ?? 'table'
        break
      case 'group':
        q.group = v || undefined
        break
      case 'height':
        q.height = /^\d+$/.test(v) && Number(v) > 0 ? Number(v) : undefined
        break
      case 'limit':
        q.limit = /^\d+$/.test(v) && Number(v) > 0 ? Number(v) : undefined
        break
    }
  }
  return q
}

/** The collection written back (the block's body). */
export function queryBody(q: NoteQuery): string {
  return [
    q.folder ? `folder: ${q.folder}` : '',
    q.tags.length ? `tag: ${q.tags.join(', ')}` : '',
    ...q.where.map((r) => `where: ${r.key}${r.op ? ` ${r.op} ${r.value ?? ''}`.trimEnd() : ''}`),
    q.sort.length ? `sort: ${q.sort.map((s) => `${s.desc ? '-' : ''}${s.key}`).join(', ')}` : '',
    q.columns.length ? `columns: ${q.columns.join(', ')}` : '',
    `view: ${q.view}`,
    q.group ? `group: ${q.group}` : '',
    q.limit ? `limit: ${q.limit}` : '',
    q.height ? `height: ${q.height}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}
export const queryMd = (q: NoteQuery): string => `\`\`\`notes\n${queryBody(q)}\n\`\`\``

/** A rule's value as compared: `today`, `today+7`, `today-1` — that day. */
function valueOf(raw: string, today: string): string {
  const m = /^(?:today|сегодня)\s*([+-]\s*\d+)?$/i.exec(raw.trim())
  return m ? shiftDay(today, m[1] ? Number(m[1].replace(/\s/g, '')) : 0) : raw.trim()
}
const NUM = /^-?\d+(?:\.\d+)?$/
const YES = /^(да|true|yes)$/i
/** Two values in order: numbers as numbers, else as text (dates `YYYY-MM-DD` too). */
function order(a: string, b: string): number {
  return NUM.test(a) && NUM.test(b) ? Number(a) - Number(b) : a.localeCompare(b, 'ru', { sensitivity: 'base' })
}
const isEmpty = (v: PropValue | undefined) => v === undefined || v === '' || (Array.isArray(v) && !v.length)
/** One value of a note's against a rule. */
function scalarMatches(v: PropValue, op: QueryOp, want: string): boolean {
  const have = typeof v === 'boolean' ? (v ? 'да' : 'нет') : String(v)
  const w = typeof v === 'boolean' && YES.test(want) ? 'да' : want
  switch (op) {
    case '=':
      return order(have, w) === 0
    case '!=':
      return order(have, w) !== 0
    case '~':
      return have.toLowerCase().includes(w.toLowerCase())
    case '<':
      return order(have, w) < 0
    case '>':
      return order(have, w) > 0
    case '<=':
      return order(have, w) <= 0
    case '>=':
      return order(have, w) >= 0
  }
}
/** A note meets a rule (a list — by any of its items; `!=` — by none). */
export function ruleMatches(n: QueryNote, r: QueryRule, today: string): boolean {
  const v = fieldOf(n, r.key)
  if (!r.op) return !isEmpty(v)
  const want = valueOf(r.value ?? '', today)
  // `= ` — no value; `!= ` — some value
  if (!want) return r.op === '!=' ? !isEmpty(v) : r.op === '=' ? isEmpty(v) : false
  if (isEmpty(v)) return r.op === '!='
  const items = Array.isArray(v) ? v : [v!]
  return r.op === '!=' ? items.every((x) => scalarMatches(x, '!=', want)) : items.some((x) => scalarMatches(x, r.op!, want))
}

/** The notes the collection picks (`today` — `YYYY-MM-DD`, for relative dates), sorted, at most its limit. */
export function runQuery(q: NoteQuery, notes: readonly QueryNote[], today: string, skip?: string): QueryNote[] {
  const inFolder = (p: string) => !q.folder || p.startsWith(`${q.folder}/`)
  const hasTags = (n: QueryNote) => q.tags.every((t) => n.tags.some((x) => x === t || x.startsWith(`${t}/`)))
  const out = notes.filter((n) => n.path !== skip && inFolder(n.path) && hasTags(n) && q.where.every((r) => ruleMatches(n, r, today)))
  const sorts = q.sort.length ? q.sort : [{ key: 'file.name', desc: false }]
  out.sort((a, b) => {
    for (const s of sorts) {
      const x = fieldOf(a, s.key)
      const y = fieldOf(b, s.key)
      // (no value — last, whichever the way)
      if (isEmpty(x) !== isEmpty(y)) return isEmpty(x) ? 1 : -1
      const c = isEmpty(x) ? 0 : order(propText(x!), propText(y!))
      if (c) return s.desc ? -c : c
    }
    return 0
  })
  return q.limit ? out.slice(0, q.limit) : out
}

/** The columns a table shows: the ones named; none named — the properties the notes have (most used first, up to 6). */
export function queryColumns(q: NoteQuery, notes: readonly QueryNote[]): string[] {
  if (q.columns.length) return q.columns
  const count = new Map<string, number>()
  for (const n of notes) for (const k of Object.keys(n.props)) if (k !== 'tags') count.set(k, (count.get(k) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => k)
}

/** A board's columns: the group's values in the notes' order of first use; the notes with none — last, under ''. */
export function boardColumns(notes: readonly QueryNote[], group: string): Array<{ value: string; notes: QueryNote[] }> {
  const cols = new Map<string, QueryNote[]>()
  for (const n of notes) {
    const v = fieldOf(n, group)
    const key = isEmpty(v) ? '' : propText(Array.isArray(v) ? v[0] : v!)
    if (!cols.has(key)) cols.set(key, [])
    cols.get(key)!.push(n)
  }
  const none = cols.get('')
  cols.delete('')
  return [...[...cols].map(([value, ns]) => ({ value, notes: ns })), ...(none ? [{ value: '', notes: none }] : [])]
}

/** What a new note of a collection gets: the values its `=` rules ask for (the board's column's group value over them). */
export function newNoteProps(q: NoteQuery, group?: { key: string; value: string }): Record<string, string> {
  const out: Record<string, string> = {}
  for (const r of q.where) if (r.op === '=' && r.value && !Object.hasOwn(NOTE_FIELDS, r.key) && !/^(today|сегодня)/i.test(r.value)) out[r.key] = r.value
  if (group?.value && !Object.hasOwn(NOTE_FIELDS, group.key)) out[group.key] = group.value
  return out
}

/** The notes as collections see them (the tree's facts: properties, tags). */
export function notesOfTree(nodes: readonly VaultNode[]): QueryNote[] {
  const out: QueryNote[] = []
  const walk = (ns: readonly VaultNode[]) => {
    for (const n of ns) {
      if (n.dir) walk(n.children ?? [])
      else if (!n.board && n.path.endsWith('.md')) {
        const props = n.props ?? {}
        const fromProps = Array.isArray(props.tags) ? props.tags : []
        out.push({ path: n.path, name: n.name, mtime: n.mtime, ctime: n.ctime, props, tags: [...new Set([...(n.tags ?? []), ...fromProps].map((t) => t.toLowerCase()))] })
      }
    }
  }
  walk(nodes)
  return out
}
