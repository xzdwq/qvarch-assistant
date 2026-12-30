import { presetId, WATCH_COLOR_VARS, type TermPreset, type TermVar, type TermWatch } from './terminal'
import { moveItem, presetToKeep, varNameError, watchEditError } from './terminalEdit'
import { groupOf } from './terminalPresets'
import { isBuiltinName } from './terminalInsertGuide'

/**
 * The terminal's lists (presets, variables, reactions) changed by an agent: several items at once, checked as the
 * dialogs check them. An item with an id changes the one there is (only the fields given), without — a new one. One bad
 * item — an error, and nothing of the call is kept.
 */
export interface ListEdit<T> {
  list: T[]
  added: T[]
  changed: T[]
  /** Sent as new, but there already just as sent: left as they are. */
  same: T[]
}
export const LIST_EDIT_MAX = 200

type Sent = Record<string, unknown>

/** The items of a call: objects, one at least. */
export function sentItems(v: unknown): Sent[] {
  if (!Array.isArray(v) || !v.length) throw new Error('Нужен непустой список items')
  if (v.length > LIST_EDIT_MAX) throw new Error(`Не больше ${LIST_EDIT_MAX} за один вызов`)
  return v.map((x, i) => {
    if (!x || typeof x !== 'object' || Array.isArray(x)) throw new Error(`Элемент ${i + 1}: ожидается объект`)
    return x as Sent
  })
}
/** A field as sent (not sent — as it was); of a wrong type — an error, never a silent default. */
const textOf = (s: Sent, key: string, was: string): string => {
  if (s[key] === undefined) return was
  if (typeof s[key] !== 'string') throw new Error(`${key} — строка`)
  return s[key]
}
const flagOf = (s: Sent, key: string, was: boolean): boolean => {
  if (s[key] === undefined) return was
  if (typeof s[key] !== 'boolean') throw new Error(`${key} — true или false`)
  return s[key]
}

/** What is particular to a list: how an item is filled in and checked, which other one it would double. */
interface ListKind<T> {
  /** An item as it was (none — a new one) with what was sent; not valid — throws. */
  fill: (was: T | undefined, sent: Sent, list: readonly T[]) => T
  /** Goes by the same name for the person. */
  twin: (a: T, b: T) => boolean
  /** Does the same. */
  equal: (a: T, b: T) => boolean
  /** Checked against the list it goes into ('' — fine). */
  problem?: (x: T, list: T[]) => string
}

function editList<T extends { id: string; name: string }>(list: readonly T[], sent: unknown, kind: ListKind<T>): ListEdit<T> {
  const out: ListEdit<T> = { list: [...list], added: [], changed: [], same: [] }
  sentItems(sent).forEach((s, i) => {
    try {
      const id = textOf(s, 'id', '')
      const was = id ? out.list.find((x) => x.id === id) : undefined
      if (id && !was) throw new Error(`нет такого id: ${id}`)
      const item = kind.fill(was, s, out.list)
      const twin = was ? undefined : out.list.find((x) => kind.twin(x, item))
      if (twin && kind.equal(twin, item)) return void out.same.push(twin)
      if (twin) throw new Error(`уже есть с другим содержимым — изменить: id ${twin.id}`)
      const bad = kind.problem?.(item, out.list)
      if (bad) throw new Error(bad)
      out.list = was ? out.list.map((x) => (x === was ? item : x)) : [...out.list, item]
      if (s.before !== undefined) out.list = putBefore(out.list, item.id, textOf(s, 'before', ''))
      ;(was ? out.changed : out.added).push(item)
    } catch (e) {
      throw new Error(`Ничего не сохранено. Элемент ${i + 1}${typeof s.name === 'string' && s.name ? ` «${s.name}»` : ''}: ${e instanceof Error ? e.message : String(e)}`)
    }
  })
  return out
}
/** An item put right before another one. */
function putBefore<T extends { id: string }>(list: T[], id: string, before: string): T[] {
  const from = list.findIndex((x) => x.id === id)
  const to = list.findIndex((x) => x.id === before)
  if (to < 0 || before === id) throw new Error(`before: нет такого id: ${before}`)
  return moveItem(list, from, from < to ? to - 1 : to)
}

/** Presets added and changed (a new one runs at once unless said otherwise; an empty group / script — taken off). */
export const editPresets = (list: readonly TermPreset[], sent: unknown): ListEdit<TermPreset> =>
  editList(list, sent, {
    fill: (was, s) => {
      const p = presetToKeep({
        id: was?.id ?? presetId(),
        name: textOf(s, 'name', was?.name ?? ''),
        cmd: textOf(s, 'cmd', was?.cmd ?? ''),
        run: flagOf(s, 'run', was?.run ?? true),
        script: textOf(s, 'script', was?.script ?? ''),
        group: textOf(s, 'group', was?.group ?? ''),
      })
      if (!p) throw new Error('нужна команда (cmd) или скрипт (script)')
      return p
    },
    twin: (a, b) => a.name === b.name && groupOf(a) === groupOf(b),
    equal: (a, b) => a.cmd === b.cmd && a.run === b.run && (a.script ?? '') === (b.script ?? ''),
  })

/** Variables added and changed (`before` — where it stands: a formula sees only the ones above it). */
export const editVars = (list: readonly TermVar[], sent: unknown): ListEdit<TermVar> =>
  editList(list, sent, {
    fill: (was, s) => {
      if (!was && s.value === undefined) throw new Error('нужно значение (value)')
      return { id: was?.id ?? presetId(), name: textOf(s, 'name', was?.name ?? '').trim(), value: textOf(s, 'value', was?.value ?? ''), js: flagOf(s, 'js', was?.js ?? false) }
    },
    twin: (a, b) => a.name === b.name,
    equal: (a, b) => a.value === b.value && a.js === b.js,
    problem: varNameError,
  })

const HEX = /^#[0-9a-f]{6}$/i
/** Reactions added and changed (a new one is on, in the next colour of the palette, named by its first pattern). */
export const editWatches = (list: readonly TermWatch[], sent: unknown): ListEdit<TermWatch> =>
  editList(list, sent, {
    fill: (was, s, now) => {
      const patterns = textOf(s, 'patterns', was?.patterns ?? '')
      const color = textOf(s, 'color', was?.color ?? `var(${WATCH_COLOR_VARS[now.length % WATCH_COLOR_VARS.length]})`)
      if (s.color !== undefined && !HEX.test(color)) throw new Error('color — #rrggbb')
      return {
        id: was?.id ?? presetId(),
        name: textOf(s, 'name', was?.name ?? '').trim() || patterns.trim().split('\n')[0].trim().slice(0, 30),
        patterns,
        ignoreCase: flagOf(s, 'ignoreCase', was?.ignoreCase ?? true),
        word: flagOf(s, 'word', was?.word ?? false),
        color,
        on: flagOf(s, 'on', was?.on ?? true),
      }
    },
    twin: (a, b) => a.name === b.name,
    equal: (a, b) => a.patterns === b.patterns && a.ignoreCase === b.ignoreCase && a.word === b.word && a.on === b.on,
    problem: watchEditError,
  })

/** Items taken out by their ids (one that is not there — an error, nothing taken out). */
export function dropItems<T extends { id: string }>(list: readonly T[], ids: unknown): { list: T[]; dropped: T[] } {
  if (!Array.isArray(ids) || !ids.length) throw new Error('Нужен непустой список ids')
  const gone = new Set(ids.map(String))
  const dropped = list.filter((x) => gone.has(x.id))
  const unknown = [...gone].filter((id) => !dropped.some((x) => x.id === id))
  if (unknown.length) throw new Error(`Ничего не удалено. Нет таких id: ${unknown.join(', ')}`)
  return { list: list.filter((x) => !gone.has(x.id)), dropped }
}

// ---------- how risky a change is ----------
const itemsOf = (args: Sent): Sent[] => (Array.isArray(args.items) ? args.items.filter((x): x is Sent => !!x && typeof x === 'object') : [])
const says = (s: Sent, ...keys: string[]) => keys.some((k) => s[k] !== undefined)

/** A preset the person knows would do something else at their click (a new one, a renamed one — no risk). */
export const presetsRisky = (args: Sent): boolean => itemsOf(args).some((s) => !!s.id && says(s, 'cmd', 'script', 'run'))
/**
 * A variable that holds code is run as soon as its value is shown (it may call `sh(…)`); one there already, or one that
 * stands in for a built-in one, goes into the person's own commands: all as risky as a command.
 */
export const varsRisky = (args: Sent): boolean =>
  itemsOf(args).some((s) => (s.id ? says(s, 'name', 'value', 'js') : s.js !== undefined && s.js !== false) || (typeof s.value === 'string' && s.value.includes('{{')) || (typeof s.name === 'string' && isBuiltinName(s.name.trim())))
