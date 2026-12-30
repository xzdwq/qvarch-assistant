/**
 * A key combination the person sets, kept by the key's place («Ctrl+KeyM»): the same key in any keyboard layout.
 * '' — none (switched off).
 */
export const DEFAULT_DICTATION_HOTKEY = 'Ctrl+KeyM'
/** The app-wide search of the header. */
export const DEFAULT_SEARCH_HOTKEY = 'Ctrl+Shift+KeyP'

/** A pressed key as both sides see it (a DOM KeyboardEvent, Electron's Input). */
export interface KeyPress {
  code: string
  ctrl: boolean
  alt: boolean
  shift: boolean
  meta: boolean
}
const MODIFIERS = [
  { name: 'Ctrl', field: 'ctrl' },
  { name: 'Alt', field: 'alt' },
  { name: 'Shift', field: 'shift' },
  { name: 'Meta', field: 'meta' },
] as const
const MODIFIER_CODE = /^(Control|Shift|Alt|Meta)(Left|Right)$/

/** The combination of a press; undefined — only modifiers are held yet. */
export function hotkeyOf(p: KeyPress): string | undefined {
  if (!p.code || MODIFIER_CODE.test(p.code)) return undefined
  return [...MODIFIERS.filter((m) => p[m.field]).map((m) => m.name), p.code].join('+')
}
/** The press is exactly this combination (no other modifier held). */
export const matchesHotkey = (hotkey: string, p: KeyPress): boolean => !!hotkey && hotkeyOf(p) === hotkey

/** Codes named otherwise than on the key. */
const KEY_NAMES: Record<string, string> = {
  Space: 'Пробел',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Meta: 'Win',
}
const partName = (part: string): string => KEY_NAMES[part] ?? part.replace(/^(Key|Digit)(?=.$)/, '')
/** As it is shown: «Ctrl + M». */
export const hotkeyLabel = (hotkey: string): string => (hotkey ? hotkey.split('+').map(partName).join(' + ') : 'не задано')

/** Editing keys every text field has: taken by the dictation, they would be lost everywhere. */
const EDITING = ['KeyA', 'KeyC', 'KeyV', 'KeyX', 'KeyY', 'KeyZ'].map((k) => `Ctrl+${k}`)
/** Keys that end or cancel something themselves — with any modifiers. */
const NEVER = new Set(['Escape', 'Enter', 'NumpadEnter', 'Tab', 'Backspace', 'Delete'])
/** Why a combination cannot be used; undefined — it can. */
export function hotkeyProblem(hotkey: string): string | undefined {
  const parts = hotkey.split('+')
  const code = parts.at(-1) ?? ''
  if (NEVER.has(code)) return 'Эта клавиша нужна самим полям ввода'
  if (EDITING.includes(hotkey)) return 'Это сочетание занято правкой текста'
  const typed = !/^F\d{1,2}$/.test(code) && !parts.some((p) => p === 'Ctrl' || p === 'Alt' || p === 'Meta')
  return typed ? 'Добавьте Ctrl, Alt или Win — иначе клавиша не сможет печатать' : undefined
}
/** A saved setting: absent or broken — the default; '' stays (switched off). */
const hotkeyOr = (def: string) => (v: unknown): string => (typeof v === 'string' && (v === '' || !hotkeyProblem(v)) ? v : def)
export const dictationHotkeyOr = hotkeyOr(DEFAULT_DICTATION_HOTKEY)
export const searchHotkeyOr = hotkeyOr(DEFAULT_SEARCH_HOTKEY)
