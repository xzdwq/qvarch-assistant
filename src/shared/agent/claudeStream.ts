import type { ModelTrace } from './agentLoop'
import { joinThoughts } from './thought'

/**
 * Claude Code's `--output-format stream-json` read as it comes: its own tools (Read, Grep, Glob…) each with what it was
 * called with and how it ended, timed by the reader's clock; and its result line (the answer, its usage). Tools of
 * ours (`mcp__…`) are left out — the app sees and records them where they run.
 */

/** A tool of its own, ended: what with, what came of it, when (the reader's clock) and how long. */
export interface StreamTool {
  /** Its call. */
  key: string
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

/** What is told as it is read, besides the tools ended: a step of its model, a tool of its own begun. */
export interface StreamTold {
  onModel?: (m: ModelTrace) => void
  onBegun?: (t: Pick<StreamTool, 'key' | 'name' | 'args'>) => void
}

/** Our tools' prefix as Claude Code names them (recorded by the app itself). */
const OURS = 'mcp__'
/** What an unanswered call is said to have given (the turn was stopped meanwhile). */
export const STREAM_NO_RESULT = '(без ответа — ход прерван)'

type Block = { type?: string; id?: string; name?: string; input?: unknown; tool_use_id?: string; content?: unknown; is_error?: boolean; text?: string; thinking?: string }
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

  /** Its model's step going on: the reasoning and the words so far, since when. */
  private step = { thought: '', text: '', since: 0 }

  constructor(
    private readonly now: () => number,
    private readonly told: StreamTold = {},
  ) {}

  /** The model's step ended (by a tool it calls, by the answer): told, when it said anything. */
  private stepEnded(calls: number): void {
    const { thought, text, since } = this.step
    if (thought || text) this.told.onModel?.({ text, ...(thought ? { thought } : {}), calls, ms: this.now() - since })
    this.step = { thought: '', text: '', since: this.now() }
  }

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
    this.stepEnded(0)
    const at = this.now()
    const cut = [...this.open].map(([key, o]) => ({ key, name: o.name, args: o.args, result: STREAM_NO_RESULT, failed: true, at: o.at, ms: at - o.at }))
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
    if (l.type === 'result') {
      this.result = l
      this.stepEnded(0)
    }
    if (l.type === 'assistant' && !l.parent_tool_use_id) {
      const words = blocksOf(l)
        .flatMap((b) => (b.type === 'text' && b.text ? [b.text] : []))
        .join('\n')
        .trim()
      if (words) this.said = words
    }
    const out: StreamTool[] = []
    // (a sub-agent's words and reasoning are not its own)
    const own = !l.parent_tool_use_id
    for (const b of blocksOf(l)) {
      if (own && l.type === 'assistant' && b.type === 'thinking') this.step.thought = joinThoughts(this.step.thought, b.thinking ?? '')
      if (own && l.type === 'assistant' && b.type === 'text') this.step.text = joinThoughts(this.step.text, b.text ?? '')
      if (own && b.type === 'tool_use') this.stepEnded(1)
      if (b.type === 'tool_use' && b.id && b.name && !b.name.startsWith(OURS)) {
        const begun = { name: b.name, args: JSON.stringify(b.input ?? {}) }
        this.open.set(b.id, { ...begun, at: this.now() })
        this.told.onBegun?.({ key: b.id, ...begun })
      }
      if (own && b.type === 'tool_result') this.step.since = this.now()
      if (b.type === 'tool_result' && b.tool_use_id) {
        const o = this.open.get(b.tool_use_id)
        if (!o) continue
        this.open.delete(b.tool_use_id)
        const failed = !!b.is_error
        out.push({ key: b.tool_use_id, name: o.name, args: o.args, result: resultSaid(textOf(b.content), failed), ...(failed ? { failed } : {}), at: o.at, ms: this.now() - o.at })
      }
    }
    return out
  }
}
