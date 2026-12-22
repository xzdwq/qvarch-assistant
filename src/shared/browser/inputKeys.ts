/**
 * Keys an AI agent presses in a page, as the DevTools protocol sends a person's (Input.dispatchKeyEvent): written as
 * Playwright writes them — `Enter`, `Escape`, `Control+A`, `Shift+Tab`, `ArrowDown`, a single character.
 */

/** A modifier and its bit in the protocol's `modifiers`. */
const MODIFIERS = { Alt: 1, Control: 2, Meta: 4, Shift: 8 } as const
type Modifier = keyof typeof MODIFIERS
/** How a modifier may be written (any case). */
const MODIFIER_WORDS: Record<string, Modifier> = { alt: 'Alt', control: 'Control', ctrl: 'Control', meta: 'Meta', cmd: 'Meta', shift: 'Shift' }

/** A named key: its `code`, its Windows key code, the text it types (none — types nothing). */
interface NamedKey {
  code: string
  keyCode: number
  text?: string
}
const NAMED_KEYS: Record<string, NamedKey> = {
  Enter: { code: 'Enter', keyCode: 13, text: '\r' },
  Escape: { code: 'Escape', keyCode: 27 },
  Tab: { code: 'Tab', keyCode: 9 },
  Backspace: { code: 'Backspace', keyCode: 8 },
  Delete: { code: 'Delete', keyCode: 46 },
  Space: { code: 'Space', keyCode: 32, text: ' ' },
  ArrowUp: { code: 'ArrowUp', keyCode: 38 },
  ArrowDown: { code: 'ArrowDown', keyCode: 40 },
  ArrowLeft: { code: 'ArrowLeft', keyCode: 37 },
  ArrowRight: { code: 'ArrowRight', keyCode: 39 },
  Home: { code: 'Home', keyCode: 36 },
  End: { code: 'End', keyCode: 35 },
  PageUp: { code: 'PageUp', keyCode: 33 },
  PageDown: { code: 'PageDown', keyCode: 34 },
  Insert: { code: 'Insert', keyCode: 45 },
  ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`F${i + 1}`, { code: `F${i + 1}`, keyCode: 112 + i }])),
}
/** The named keys, as an agent is told them. */
export const INPUT_KEY_NAMES = Object.keys(NAMED_KEYS)

/** A key press as the protocol takes it (`key` — its value, `text` — what it types). */
export interface KeyPress {
  key: string
  code: string
  keyCode: number
  modifiers: number
  text?: string
}

/** A single character's key: a letter / digit by its place on the keyboard, any other — by itself. */
function charKey(ch: string): NamedKey {
  if (/^[a-z]$/i.test(ch)) return { code: `Key${ch.toUpperCase()}`, keyCode: ch.toUpperCase().charCodeAt(0), text: ch }
  if (/^\d$/.test(ch)) return { code: `Digit${ch}`, keyCode: ch.charCodeAt(0), text: ch }
  return { code: '', keyCode: 0, text: ch }
}

/** A combination read (`Control+Shift+A`); a mistake — said plainly, with the keys there are. */
export function parseKeyPress(spec: string): KeyPress | { error: string } {
  const s = spec.trim()
  // (`+` itself is a key: `Control++`, or `+` alone)
  const plus = s === '+' || s.endsWith('++')
  const parts = (plus ? s.slice(0, -2) : s).split('+').filter((p, i, all) => p !== '' || i < all.length - 1)
  const keyWord = plus ? '+' : (parts.pop() ?? '')
  let modifiers = 0
  for (const p of parts) {
    const m = MODIFIER_WORDS[p.trim().toLowerCase()]
    if (!m) return { error: `Не модификатор: «${p}» (бывают Control, Shift, Alt, Meta)` }
    modifiers |= MODIFIERS[m]
  }
  const named = Object.keys(NAMED_KEYS).find((k) => k.toLowerCase() === keyWord.toLowerCase())
  const k = named ? NAMED_KEYS[named] : [...keyWord].length === 1 ? charKey(keyWord) : undefined
  if (!k) return { error: `Неизвестная клавиша «${keyWord}» — одна буква / цифра / знак или: ${INPUT_KEY_NAMES.join(', ')}` }
  const key = named ?? (modifiers & MODIFIERS.Shift && /^[a-z]$/.test(keyWord) ? keyWord.toUpperCase() : keyWord)
  // a combination with Control / Alt / Meta types nothing (it is a command); Shift types the capital
  const types = k.text !== undefined && !(modifiers & (MODIFIERS.Control | MODIFIERS.Alt | MODIFIERS.Meta))
  return { key: named === 'Space' ? ' ' : key, code: k.code, keyCode: k.keyCode, modifiers, ...(types ? { text: named ? k.text : key } : {}) }
}
