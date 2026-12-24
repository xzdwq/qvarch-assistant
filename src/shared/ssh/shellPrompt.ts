import { stripAnsi } from '../shell/output'

/** How much of the output's end is kept to read its last line. */
const TAIL_MAX = 4000
/**
 * A line that asks for an answer, not a shell's prompt: it ends with a colon or a question mark (`Password:`,
 * `[y/N]?`), or offers choices at its end (`(yes/no)`).
 */
const QUESTION = /[:?：？]$|[[(]\w+(?:\/\w+)+[\])]$/
/** What a terminal answers by itself (its kind, the cursor's place, focus): nobody typed it. */
const REPLY = /^(?:\x1b\[[?>=]?[\d;]*[cnRIO]|\x1b[\]P][^\x07\x1b]*(?:\x07|\x1b\\))+$/

/**
 * A fresh shell watched for an empty prompt: its last line from the output, what was typed meanwhile. Typing makes the
 * line not empty; it is empty again when, after Enter, the same prompt came back (or — the typing answered a question —
 * a line that is not one).
 */
export class ShellPromptState {
  private tail = ''
  /** The line the typing began on, and whether it was ended by Enter. */
  private typing?: { on: string; entered: boolean }

  printed(d: string): void {
    this.tail = (this.tail + d).slice(-TAIL_MAX)
  }
  typed(d: string): void {
    if (!d || REPLY.test(d)) return
    this.typing ??= { on: this.line(), entered: false }
    // (Ctrl+C ends the line too)
    this.typing.entered = /[\r\n\x03]$/.test(d)
  }
  /** An empty prompt as far as it can be told: a line is begun, it asks nothing, nothing is typed on it. */
  free(): boolean {
    const line = this.line()
    if (!line || QUESTION.test(line)) return false
    if (!this.typing) return true
    return this.typing.entered && (line === this.typing.on || QUESTION.test(this.typing.on))
  }
  /** The last line as seen (rewritten by \r — its last writing). */
  private line(): string {
    const last = stripAnsi(this.tail).split('\n').pop() ?? ''
    return last.replace(/\r+$/, '').split('\r').pop()!.trim()
  }
}
