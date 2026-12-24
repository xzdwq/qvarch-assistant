import type { StatusChange } from '../extensions/appHost'

/** A site's field: its id and name. */
export interface JiraField {
  id: string
  name?: string
}

/** A task's changelog as Jira gives it (`expand=changelog`), its needed part. */
interface History {
  id?: unknown
  created?: string
  author?: { accountId?: string }
  items?: Array<{ field?: string; fromString?: string; toString?: unknown }>
}

/** The latest change of a task's status in its changelog (none — it never moved). */
export function lastStatusChange(changelog: unknown, myAccountId?: string): StatusChange | undefined {
  const histories = (changelog as { histories?: History[] } | undefined)?.histories
  let last: StatusChange | undefined
  for (const h of Array.isArray(histories) ? histories : []) {
    const at = Date.parse(h.created ?? '')
    const move = h.items?.find((i) => i.field === 'status')
    if (!move || !(at > (last?.at ?? 0))) continue
    last = { id: String(h.id), from: String(move.fromString ?? ''), to: Object.hasOwn(move, 'toString') ? String(move.toString) : '', at, mine: !!myAccountId && h.author?.accountId === myAccountId }
  }
  return last
}

const plain = (s: string | undefined) => (s ?? '').trim().toLowerCase()
/** The site's fields a name (or an id) means: several may share a name. */
export function fieldIds(fields: readonly JiraField[], wanted: string): string[] {
  const byId = fields.find((f) => f.id === wanted.trim())
  if (byId) return [byId.id]
  const name = plain(wanted)
  const same = fields.filter((f) => plain(f.name) === name)
  if (same.length) return same.map((f) => f.id)
  const alike = name ? [...new Set(fields.filter((f) => plain(f.name).includes(name)).map((f) => f.name))].slice(0, 10) : []
  throw new Error(`Нет поля «${wanted}»${alike.length ? ` — похожие: ${alike.join(', ')}` : ''}`)
}

const isFilled = (v: unknown) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)
/** The value of the one field filled among `ids` (none is — null). */
export function pickField(ids: readonly string[], values: Record<string, unknown>): unknown {
  const filled = ids.filter((id) => isFilled(values[id]))
  if (filled.length > 1) throw new Error(`Полей с таким названием несколько, и заполнены: ${filled.join(', ')} — укажи id`)
  return filled.length ? values[filled[0]] : null
}
