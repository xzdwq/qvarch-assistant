/**
 * Claude Code's `--output-format stream-json` read as it comes: its own tools (Read, Grep, Glob…) each with what it was
 * called with and how it ended, timed by the reader's clock; and its result line (the answer, its usage). Tools of
 * ours (`mcp__…`) are left out — the app sees and records them where they run.
 */

/** A tool of its own, ended: what with, what came of it, when (the reader's clock) and how long. */
export interface StreamTool {
  name: string
  args: string
  result: string
  failed?: boolean
  at: number
  ms: number
}
/** The result line: the answer, whether it failed, what it cost. */
export interface StreamResult {
  result?: unknown
  is_error?: boolean
  [k: string]: unknown
}

/** Our tools' prefix as Claude Code names them (recorded by the app itself). */
const OURS = 'mcp__'
/** What an unanswered call is said to have given (the turn was stopped meanwhile). */
export const STREAM_NO_RESULT = '(без ответа — ход прерван)'

type Block = { type?: string; id?: string; name?: string; input?: unknown; tool_use_id?: string; content?: unknown; is_error?: boolean; text?: string }
type Line = { type?: string; message?: { content?: unknown }; parent_tool_use_id?: string | null } & StreamResult

const blocksOf = (l: Line): Block[] => (Array.isArray(l.message?.content) ? (l.message.content as Block[]) : [])
/** A tool result's text: a string, or its text parts. */
const textOf = (c: unknown): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((p: Block) => (typeof p?.text === 'string' ? p.text : '')).join('\n') : '')
/**
 * What is kept of a result: a failure's words; a success — its size only (a file's text never goes into the chat's
 * steps, which every member sees).
 */
export function resultSaid(text: string, failed: boolean): string {
  if (failed) return text.trim() || 'ошибка'
  const lines = text ? text.split('\n').length : 0
  return lines ? `готово · строк: ${lines}` : 'готово · пусто'
}

export class ClaudeStream {
  private carry = ''
  private readonly open = new Map<string, { name: string; args: string; at: number }>()
  /** The result line, once it came. */
  result?: StreamResult
  /** Its last words so far (a turn stopped before its result keeps them; a sub-agent's are not its own). */
  said = ''

  constructor(private readonly now: () => number) {}

  /** A piece of the output: the tools it ended. */
  feed(chunk: string): StreamTool[] {
    const text = this.carry + chunk
    const lines = text.split('\n')
    this.carry = lines.pop() ?? ''
    return lines.flatMap((l) => this.line(l))
  }
  /** The output ended: its last line read; calls never answered — ended as cut. */
  end(): StreamTool[] {
    const last = this.carry
    this.carry = ''
    const done = this.line(last)
    const at = this.now()
    const cut = [...this.open.values()].map((o) => ({ name: o.name, args: o.args, result: STREAM_NO_RESULT, failed: true, at: o.at, ms: at - o.at }))
    this.open.clear()
    return [...done, ...cut]
  }

  private line(raw: string): StreamTool[] {
    const s = raw.trim()
    if (!s.startsWith('{')) return []
    let l: Line
    try {
      l = JSON.parse(s) as Line
    } catch {
      return []
    }
    if (l.type === 'result') this.result = l
    if (l.type === 'assistant' && !l.parent_tool_use_id) {
      const words = blocksOf(l)
        .flatMap((b) => (b.type === 'text' && b.text ? [b.text] : []))
        .join('\n')
        .trim()
      if (words) this.said = words
    }
    const out: StreamTool[] = []
    for (const b of blocksOf(l)) {
      if (b.type === 'tool_use' && b.id && b.name && !b.name.startsWith(OURS)) this.open.set(b.id, { name: b.name, args: JSON.stringify(b.input ?? {}), at: this.now() })
      if (b.type === 'tool_result' && b.tool_use_id) {
        const o = this.open.get(b.tool_use_id)
        if (!o) continue
        this.open.delete(b.tool_use_id)
        const failed = !!b.is_error
        out.push({ name: o.name, args: o.args, result: resultSaid(textOf(b.content), failed), ...(failed ? { failed } : {}), at: o.at, ms: this.now() - o.at })
      }
    }
    return out
  }
}
