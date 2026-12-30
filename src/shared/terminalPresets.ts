import type { TermPreset } from './terminal'
import { moveItem } from './terminalEdit'

/**
 * The terminal's presets as they are filled in and listed: the values a command asks for (`{{?name}}`, `ask('…')`),
 * the command with what was typed, and the presets' groups.
 */

// ---------- the values asked for before a command runs ----------
/** A value the person gives when the preset is picked. */
export interface PresetField {
  label: string
  /** What the field starts with. */
  def: string
  /** Has to be filled (`{{?name}}` with no `=`). */
  required: boolean
  /** Typed as dots (a password by its name). */
  secret: boolean
}
/** A command cut into its plain text and the places the asked values go to. */
export interface CommandPiece {
  text: string
  /** The field whose value goes here (none — plain text). */
  field?: string
}

/** What is inside `{{ … }}` of an asked value: `?name` or `?name=default`. */
const FIELD_INSERT = /^\s*\?\s*([^=]+?)\s*(?:=([\s\S]*))?$/
/** An `ask('Question', 'default')` call, anywhere in an insert. */
const ASK_CALL = /ask\(\s*(['"`])((?:\\.|(?!\1).)*)\1\s*(?:,\s*(['"`])((?:\\.|(?!\3).)*)\3)?\s*\)/g
/** An insert that is one ask(…) call and nothing more: its value stands in the command as typed. */
const ONLY_ASK = new RegExp(`^\\s*${ASK_CALL.source}\\s*$`)
const INSERT = /\{\{([\s\S]+?)\}\}/g
/** A field whose value is not shown on the screen. */
const SECRET_NAME = /passw|пароль|secret|секрет|token|токен/i
export const isSecretName = (name: string): boolean => SECRET_NAME.test(name)

/** An insert's inside read as an asked value (`?name=default`), or undefined — it is JavaScript. */
export function fieldInsert(expr: string): { label: string; def?: string } | undefined {
  const m = expr.match(FIELD_INSERT)
  return m ? { label: m[1], def: m[2]?.trim() } : undefined
}

/** Everything a command asks for, each name once, in the order met. */
export function presetFields(cmd: string): PresetField[] {
  const out: PresetField[] = []
  const add = (label: string, def: string, required: boolean): void => {
    const had = out.find((f) => f.label === label)
    if (!had) out.push({ label, def, required, secret: isSecretName(label) })
    // (asked again with a default: that one starts the field)
    else if (!had.def && def) had.def = def
  }
  for (const [, expr] of cmd.matchAll(INSERT)) {
    const own = fieldInsert(expr)
    if (own) add(own.label, own.def ?? '', own.def === undefined)
    else for (const m of expr.matchAll(ASK_CALL)) add(m[2], m[4] ?? '', false)
  }
  return out
}

/** The command for the preview: the places of the asked values apart from the rest (other inserts stay as written). */
export function commandPieces(cmd: string): CommandPiece[] {
  const out: CommandPiece[] = []
  let at = 0
  for (const m of cmd.matchAll(INSERT)) {
    const field = fieldInsert(m[1])?.label ?? m[1].match(ONLY_ASK)?.[2]
    if (field === undefined) continue
    if (m.index > at) out.push({ text: cmd.slice(at, m.index) })
    out.push({ text: m[0], field })
    at = m.index + m[0].length
  }
  if (at < cmd.length) out.push({ text: cmd.slice(at) })
  return out
}

// ---------- groups ----------
/** A row of the presets' list: a group's head, or a preset (in a group or in none). */
export type PresetRow = { kind: 'group'; name: string; count: number; folded: boolean } | { kind: 'preset'; preset: TermPreset }

export const groupOf = (p: TermPreset): string => p.group?.trim() ?? ''
/** The groups there are, in the order they are listed. */
export const presetGroups = (presets: TermPreset[]): string[] => [...new Set(presets.map(groupOf).filter(Boolean))]

const withGroup = (p: TermPreset, name: string): TermPreset => {
  const { group: _was, ...rest } = p
  return name ? { ...rest, group: name } : rest
}

/**
 * The list as shown: the presets of no group first, then each group's head and (unfolded) its presets.
 * While one is dragged: `keep` — it is shown whatever its group is, `groups` — the heads as they were (one emptied stays).
 */
export function presetRows(presets: TermPreset[], folded: ReadonlySet<string>, drag?: { keep: string; groups: string[] }): PresetRow[] {
  const rowsOf = (name: string) => presets.filter((p) => groupOf(p) === name)
  const out: PresetRow[] = rowsOf('').map((preset) => ({ kind: 'preset', preset }))
  for (const name of drag?.groups ?? presetGroups(presets)) {
    const mine = rowsOf(name)
    out.push({ kind: 'group', name, count: mine.length, folded: folded.has(name) })
    for (const preset of mine) if (!folded.has(name) || preset.id === drag?.keep) out.push({ kind: 'preset', preset })
  }
  return out
}

/** A preset's row moved to another row's place: it joins the group whose head is above it there. */
export function movePresetRow(presets: TermPreset[], folded: ReadonlySet<string>, drag: { keep: string; groups: string[] }, from: number, to: number): TermPreset[] {
  const rows = moveItem(presetRows(presets, folded, drag), from, to)
  const moved = rows[to]
  if (moved?.kind !== 'preset') return presets
  let group = ''
  /** The preset right above it in its group (none — it goes first there). */
  let above: string | undefined
  for (const r of rows.slice(0, to)) {
    if (r.kind === 'group') [group, above] = [r.name, undefined]
    else above = r.preset.id
  }
  const rest = presets.filter((p) => p.id !== moved.preset.id)
  const out: TermPreset[] = []
  for (const name of ['', ...drag.groups]) {
    const mine = rest.filter((p) => groupOf(p) === name)
    if (name === group) mine.splice(above ? mine.findIndex((p) => p.id === above) + 1 : 0, 0, withGroup(moved.preset, group))
    out.push(...mine)
  }
  return out
}

/** A group renamed (into one there is — joined with it); an empty name — the group is gone, its presets stay. */
export function renamePresetGroup(presets: TermPreset[], from: string, to: string): TermPreset[] {
  return presets.map((p) => (groupOf(p) === from ? withGroup(p, to.trim()) : p))
}

/** A group put one place up or down among the groups. */
export function shiftPresetGroup(presets: TermPreset[], name: string, step: 1 | -1): TermPreset[] {
  const groups = presetGroups(presets)
  const at = groups.indexOf(name)
  if (at < 0 || !groups[at + step]) return presets
  return ['', ...moveItem(groups, at, at + step)].flatMap((g) => presets.filter((p) => groupOf(p) === g))
}
