import { MENU_ORDER, NOTE_COMMANDS, noteCommand, type NoteCommandId } from './registry'
import type { NoteCommand } from './command'

/**
 * Note templates («пресеты»): named lists of what to put in a note in order — a component (an «@» command), a line
 * (a filled or an empty one), a word (glued to the line before it). Kept by the app; one of them is the current.
 * Pure operations: each gives the store anew.
 */

/** What a template's item is. */
export const PRESET_ITEM_KINDS = ['component', 'line', 'word'] as const
export type PresetItemKind = (typeof PRESET_ITEM_KINDS)[number]

export type PresetItem = { id: string; kind: 'component'; command: NoteCommandId } | { id: string; kind: 'line'; text: string } | { id: string; kind: 'word'; text: string }
export type PresetItemDraft = PresetItem extends infer T ? (T extends PresetItem ? Omit<T, 'id'> : never) : never

export interface NotePreset {
  id: string
  name: string
  items: PresetItem[]
}
export interface PresetStore {
  presets: NotePreset[]
  /** The current template's id (none — the first). */
  current?: string
}
export const EMPTY_PRESET_STORE: PresetStore = { presets: [] }

/** The «@» commands a template can hold (the ones that ask nothing when put in), in the menu's order. */
export const PRESET_COMMANDS: readonly NoteCommand[] = NOTE_COMMANDS.filter((c) => c.preset !== false)
const isPresetCommand = (id: unknown): id is NoteCommandId => typeof id === 'string' && (MENU_ORDER as readonly string[]).includes(id) && noteCommand(id as NoteCommandId).preset !== false

const str = (v: unknown): v is string => typeof v === 'string'
function readItem(v: unknown): PresetItem | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as Record<string, unknown>
  if (!str(o.id)) return undefined
  switch (o.kind as PresetItemKind) {
    case 'component':
      return isPresetCommand(o.command) ? { id: o.id, kind: 'component', command: o.command } : undefined
    case 'line':
      return str(o.text) ? { id: o.id, kind: 'line', text: o.text } : undefined
    case 'word':
      return str(o.text) && o.text ? { id: o.id, kind: 'word', text: o.text } : undefined
    default:
      return undefined
  }
}
/** The store read from what was kept (anything broken or unknown dropped: a command gone, a kind unknown). */
export function readPresetStore(raw: unknown): PresetStore {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as PresetStore).presets)) return EMPTY_PRESET_STORE
  const presets = (raw as PresetStore).presets.flatMap((p): NotePreset[] => {
    if (!p || !str(p.id) || !str(p.name) || !Array.isArray(p.items)) return []
    return [{ id: p.id, name: p.name, items: p.items.flatMap((i) => readItem(i) ?? []) }]
  })
  const cur = (raw as PresetStore).current
  return { presets, ...(str(cur) && presets.some((p) => p.id === cur) ? { current: cur } : {}) }
}

/** The current template (none — no templates). */
export const currentPreset = (s: PresetStore): NotePreset | undefined => s.presets.find((p) => p.id === s.current) ?? s.presets[0]

/** A name not taken: «Шаблон 1», «Шаблон 2»… (a copy's — its own name, then «Имя 2», «Имя 3»…). */
export function freePresetName(s: PresetStore, copyOf?: string): string {
  const taken = new Set(s.presets.map((p) => p.name))
  for (let n = 1; ; n++) {
    const name = copyOf ? (n === 1 ? copyOf : `${copyOf} ${n}`) : `Шаблон ${n}`
    if (!taken.has(name)) return name
  }
}

/** A template added (after the current one) and made the current; `items` — a copy's. */
export function addPreset(s: PresetStore, id: string, name: string, items: PresetItem[] = []): PresetStore {
  const at = s.presets.findIndex((p) => p.id === currentPreset(s)?.id)
  const presets = [...s.presets]
  presets.splice(at + 1, 0, { id, name: name.trim() || freePresetName(s), items })
  return { presets, current: id }
}
export const selectPreset = (s: PresetStore, id: string): PresetStore => (s.presets.some((p) => p.id === id) ? { ...s, current: id } : s)
/** The next / previous template made the current (round). */
export function stepPreset(s: PresetStore, dir: 1 | -1): PresetStore {
  const n = s.presets.length
  if (n < 2) return s
  const at = s.presets.findIndex((p) => p.id === currentPreset(s)?.id)
  return { ...s, current: s.presets[(at + dir + n) % n].id }
}
/** A template removed; it was the current — its neighbour is (the next, at the end — the one before). */
export function removePreset(s: PresetStore, id: string): PresetStore {
  const at = s.presets.findIndex((p) => p.id === id)
  if (at < 0) return s
  const presets = s.presets.filter((p) => p.id !== id)
  const wasCurrent = currentPreset(s)?.id === id
  const current = wasCurrent ? presets[Math.min(at, presets.length - 1)]?.id : s.current
  return { presets, ...(current ? { current } : {}) }
}
const withPreset = (s: PresetStore, id: string, f: (p: NotePreset) => NotePreset): PresetStore => ({ ...s, presets: s.presets.map((p) => (p.id === id ? f(p) : p)) })
/** A template renamed (an empty name — kept as it was). */
export const renamePreset = (s: PresetStore, id: string, name: string): PresetStore => (name.trim() ? withPreset(s, id, (p) => ({ ...p, name: name.trim() })) : s)

/** An item put into a template at a place (none — at its end). */
export const addPresetItem = (s: PresetStore, presetId: string, item: PresetItem, at?: number): PresetStore =>
  withPreset(s, presetId, (p) => {
    const items = [...p.items]
    items.splice(at ?? items.length, 0, item)
    return { ...p, items }
  })
/** An item changed (a word left empty becomes nothing: removed). */
export const updatePresetItem = (s: PresetStore, presetId: string, item: PresetItem): PresetStore =>
  item.kind === 'word' && !item.text ? removePresetItem(s, presetId, item.id) : withPreset(s, presetId, (p) => ({ ...p, items: p.items.map((i) => (i.id === item.id ? item : i)) }))
export const removePresetItem = (s: PresetStore, presetId: string, itemId: string): PresetStore => withPreset(s, presetId, (p) => ({ ...p, items: p.items.filter((i) => i.id !== itemId) }))
/** An item moved to the gap `to` (0 — before the first, n — after the last; counted among the items as they were). */
export const movePresetItem = (s: PresetStore, presetId: string, itemId: string, to: number): PresetStore =>
  withPreset(s, presetId, (p) => {
    const from = p.items.findIndex((i) => i.id === itemId)
    if (from < 0) return p
    const items = p.items.filter((i) => i.id !== itemId)
    items.splice(to > from ? to - 1 : to, 0, p.items[from])
    return { ...p, items }
  })

/** What an item is called (its hint): the component's title, the line's text. */
export function presetItemTitle(i: PresetItem): string {
  switch (i.kind) {
    case 'component':
      return noteCommand(i.command).title
    case 'line':
      return i.text ? `Строка «${i.text}»` : 'Пустая строка'
    case 'word':
      return `Слово «${i.text}»`
  }
}
/** A template's initials for its narrow button: the first letters of its first two words, else its first two. */
export function presetInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const s = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '').slice(0, 2)
  return s.toUpperCase()
}
/** A text item's short sign in a narrow button: its first letters (spaces and punctuation dropped — unless it is all of it). */
export const presetTextSign = (text: string, n = 3): string => (text.replace(/[\s:;,.—-]+/g, '') || text.trim() || text).slice(0, n)
