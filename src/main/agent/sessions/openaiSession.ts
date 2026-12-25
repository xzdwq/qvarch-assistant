import type { ModelSession, ModelStep, ToolResult, ToolSpec } from '../../../shared/agent/agentLoop'
import { openAiError, openAiResults, openAiTools, readOpenAiReply, toolsRefused, type OpenAiMessage } from '../../../shared/agent/openaiWire'
import type { JsonObject } from '../../../shared/agent/providers'
import type { ThinkSend } from '../../../shared/agent/thinkJson'
import { THINK_NOT_TAKEN, THINK_OR_TOOLS, thinkRefused, thinkWithToolsRefused } from '../../../shared/agent/thought'

/**
 * A conversation over Chat Completions (OpenAI, OpenRouter, Ollama, a compatible server). A model that cannot call
 * tools is asked again without them — it answers from what it was given.
 */
export class OpenAiSession implements ModelSession {
  private readonly messages: OpenAiMessage[]
  private tools: ToolSpec[]
  /** The model answers without tools (it refused them). */
  toolless = false
  /** What its requests say of reasoning (none — as the model does). */
  private think?: ThinkSend
  /** The reasoning was turned off for the tools' sake (once). */
  private quieted = false
  /** Why its reasoning is not as asked (said under the answer). */
  thinkNote?: string

  /** `quiet` — what turns this provider's reasoning off (a model that reasons only without tools gets it). */
  constructor(private readonly o: { baseUrl: string; key?: string; headers?: Record<string, string>; model: string; system: string; prompt: string; tools: ToolSpec[]; think?: ThinkSend; quiet?: JsonObject }) {
    this.think = o.think
    this.messages = [
      { role: 'system', content: o.system },
      { role: 'user', content: o.prompt },
    ]
    this.tools = o.tools
  }
  /** The next step's tools (a model that refused tools stays without them). */
  useTools(tools: ToolSpec[]): void {
    if (!this.toolless) this.tools = tools
  }

  /**
   * The reasoning setting refused: changed for the next try (true), or nothing to change (false). The tools matter
   * more than the reasoning: a model that cannot do both keeps the tools. The person's own JSON is never changed.
   */
  private eased(status: number, text: string): boolean {
    if (this.think?.own || !thinkRefused(status, text)) return false
    if (this.tools.length && this.o.quiet && !this.quieted && thinkWithToolsRefused(status, text)) {
      this.quieted = true
      this.think = { json: this.o.quiet, own: false }
      this.thinkNote = THINK_OR_TOOLS
      return true
    }
    if (!this.think) return false
    this.think = undefined
    this.thinkNote = THINK_NOT_TAKEN
    return true
  }

  async step(signal: AbortSignal): Promise<ModelStep> {
    const body = { ...this.think?.json, model: this.o.model, messages: this.messages, ...(this.tools.length ? { tools: openAiTools(this.tools) } : {}) }
    const res = await openAiFetch(this.o, '/chat/completions', { method: 'POST', body: JSON.stringify(body), signal })
    const text = await res.text()
    if (!res.ok) {
      if (this.eased(res.status, text)) return this.step(signal)
      // (the person's own reasoning JSON refused: its error said, the tools not dropped for it)
      const ownRefused = !!this.think?.own && thinkRefused(res.status, text)
      if (this.tools.length && !ownRefused && toolsRefused(res.status, text)) {
        this.tools = []
        this.toolless = true
        return this.step(signal)
      }
      throw new Error(openAiError(res.status, text))
    }
    const { step, message } = readOpenAiReply(JSON.parse(text))
    this.messages.push(message)
    return step
  }

  answer(results: ToolResult[]): void {
    this.messages.push(...openAiResults(results))
  }
}

type Conn = { baseUrl: string; key?: string; headers?: Record<string, string> }
/** A request to the server (its key, its own headers); no connection — said so, with the address. */
async function openAiFetch(c: Conn, path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${c.baseUrl}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(c.key ? { Authorization: `Bearer ${c.key}` } : {}), ...c.headers },
    })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new Error(`Нет связи с ${c.baseUrl}`)
  }
}
/** The models the server offers. */
export async function openAiModels(c: Conn): Promise<string[]> {
  const res = await openAiFetch(c, '/models', { method: 'GET' })
  const text = await res.text()
  if (!res.ok) throw new Error(openAiError(res.status, text))
  const data = (JSON.parse(text) as { data?: Array<{ id?: string }> }).data ?? []
  return data.map((m) => m.id ?? '').filter(Boolean).sort()
}
