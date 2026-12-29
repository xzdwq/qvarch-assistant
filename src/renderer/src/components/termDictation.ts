import type { Terminal } from '@xterm/xterm'
import { DICTATION_TAKER, type DictationTaker } from '@shared/voice/dictation'

/** What a terminal tells its program when the focus comes and goes: not typing. */
const FOCUS_REPORTS: ReadonlySet<string> = new Set(['\x1b[I', '\x1b[O'])

/** The character left of the terminal's cursor (a line wrapped — the end of its row above); '' — the line's start. */
function beforeCursor(term: Terminal): string {
  const b = term.buffer.active
  const row = b.baseY + b.cursorY
  const line = b.getLine(row)
  if (b.cursorX) return line?.translateToString(false, 0, b.cursorX).slice(-1) ?? ''
  return line?.isWrapped ? (b.getLine(row - 1)?.translateToString(false).slice(-1) ?? '') : ''
}

/**
 * Dictation into a terminal: its text field is only a trap for keys, so the text goes in as a paste (nothing is run)
 * and the place is read from the screen. `alive` — there is a shell to type into.
 */
export function takeDictation(term: Terminal, alive: () => boolean): void {
  /** How the text dictated last ended, nothing typed since (a program may draw its cursor elsewhere). */
  let ended = ''
  term.onData((d) => !FOCUS_REPORTS.has(d) && (ended = ''))
  const taker: DictationTaker = {
    takes: alive,
    before: () => ended || beforeCursor(term),
    insert: (text) => {
      term.clearSelection()
      term.paste(text)
      ended = text.slice(-1)
    },
  }
  Object.assign(term.textarea!, { [Symbol.for(DICTATION_TAKER)]: taker })
}
