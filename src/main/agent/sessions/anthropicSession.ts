import type Anthropic from '@anthropic-ai/sdk'
import type { ModelSession, ModelStep, ToolResult, ToolSpec } from '../../../shared/agent/agentLoop'
import type { ThinkSend } from '../../../shared/agent/thinkJson'
import { joinThoughts, THINK_NOT_TAKEN, thinkRefused } from '../../../shared/agent/thought'

/** A conversation with Claude over the Messages API (the official SDK): its history kept as the API takes it. */
const anthropicTools = (tools: ToolSpec[]): Anthropic.Tool[] => tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema as Anthropic.Tool.InputSchema }))

// the SDK, loaded with the first request (it is big; nothing needs it at the app's start)
let sdk: typeof Anthropic | undefined
const anthropicSdk = async (): Promise<typeof Anthropic> => (sdk ??= (await import('@anthropic-ai/sdk')).default)
const makeClient = async (key: string, baseUrl?: string): Promise<Anthropic> => new (await anthropicSdk())({ apiKey: key, ...(baseUrl ? { baseURL: baseUrl } : {}) })

/** Up to here the request is kept by the provider: the next step with the same beginning reads it back at a tenth of the price. */
const CACHED = { cache_control: { type: 'ephemeral' } } as const satisfies { cache_control: Anthropic.CacheControlEphemeral }

/** The history with its last person's / results' message marked: the next step adds after it. The history itself stays as it is. */
function cachedTalk(messages: readonly Anthropic.MessageParam[]): Anthropic.MessageParam[] {
  const at = messages.findLastIndex((m) => m.role === 'user')
  return messages.map((m, i) => {
    if (i !== at || m.role !== 'user') return m
    const blocks = typeof m.content === 'string' ? [{ type: 'text' as const, text: m.content }] : m.content
    // (only our own blocks are in these messages: the prompt, the tools' results — each may be marked)
    return { ...m, content: blocks.map((b, n) => (n === blocks.length - 1 ? ({ ...b, ...CACHED } as Anthropic.ContentBlockParam) : b)) }
  })
}

export class AnthropicSession implements ModelSession {
  private client?: Anthropic
  private readonly messages: Anthropic.MessageParam[]
  private tools: Anthropic.Tool[]
  /** The first step's tools: the later steps' lists begin with them (the loaded ones come after). */
  private firstTools?: readonly string[]
  /** What its requests say of reasoning (none — as the model does). */
  private think?: ThinkSend
  /** Why its reasoning is not as asked (said under the answer). */
  thinkNote?: string

  constructor(
    private readonly o: { key: string; baseUrl?: string; model: string; system: string; prompt: string; tools: ToolSpec[]; think?: ThinkSend },
  ) {
    this.think = o.think
    this.messages = [{ role: 'user', content: o.prompt }]
    this.tools = anthropicTools(o.tools)
  }
  /** The next step's tools. */
  useTools(tools: ToolSpec[]): void {
    this.tools = anthropicTools(tools)
  }

  /**
   * What is sent of the conversation. With tools (a turn of many steps, each sending all before it again) it is marked
   * for the provider's cache: the tools every step has, the rules, the talk so far — a tool loaded changes the list, so
   * the rules and the talk are kept anew, the tools before it are not. A session of one step (no tools) — as it is.
   */
  private request(): Pick<Anthropic.MessageCreateParamsNonStreaming, 'system' | 'messages' | 'tools'> {
    const { system } = this.o
    if (!this.tools.length) return { system, messages: [...this.messages] }
    const first = (this.firstTools ??= this.tools.map((t) => t.name))
    const changed = this.tools.findIndex((t, i) => t.name !== first[i])
    const steady = (changed < 0 ? this.tools.length : changed) - 1
    return {
      tools: this.tools.map((t, i) => (i === steady ? { ...t, ...CACHED } : t)),
      // (an empty text cannot be marked)
      system: system ? [{ type: 'text', text: system, ...CACHED }] : system,
      messages: cachedTalk(this.messages),
    }
  }

  /**
   * One request. The ready reasoning setting refused (a model that always reasons, or never does) — asked again
   * without it; the person's own JSON refused — the error as it is. Only the first request tells: later ones may be
   * refused for the reasoning in the history, not for the setting.
   */
  private async send(client: Anthropic, signal: AbortSignal): Promise<Anthropic.Message> {
    // (max_tokens may be the person's: a reasoning budget must fit in it)
    const body = () => ({ max_tokens: 16000, ...this.think?.json, model: this.o.model, ...this.request() }) as Anthropic.MessageCreateParamsNonStreaming
    try {
      return await client.messages.create(body(), { signal })
    } catch (e) {
      const { status, message } = e as { status?: number; message?: string }
      if (!this.think || this.think.own || this.messages.length > 1 || !thinkRefused(status ?? 0, message ?? '')) throw e
      this.think = undefined
      this.thinkNote = THINK_NOT_TAKEN
      return client.messages.create(body(), { signal })
    }
  }

  async step(signal: AbortSignal): Promise<ModelStep> {
    const client = (this.client ??= await makeClient(this.o.key, this.o.baseUrl))
    let reasoned = ''
    for (;;) {
      const r = await this.send(client, signal)
      // (hidden by the model's default — the blocks come empty)
      reasoned = joinThoughts(reasoned, ...r.content.map((b) => (b.type === 'thinking' ? b.thinking : '')))
      const thought = reasoned ? { thought: reasoned } : {}
      const text = r.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('\n')
      // a server-side pause: the turn goes on as it was
      if (r.stop_reason === 'pause_turn') {
        this.messages.push({ role: 'assistant', content: r.content })
        continue
      }
      if (r.stop_reason === 'refusal') return { text, ...thought, calls: [], stopped: 'Модель отказалась отвечать' }
      const uses = r.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
      // (a tool's arguments cut off by the size limit are never run)
      if (r.stop_reason === 'max_tokens') return { text, ...thought, calls: [], stopped: uses.length ? 'Ответ модели оборван (лимит длины)' : 'Ответ обрезан по длине' }
      this.messages.push({ role: 'assistant', content: r.content })
      return { text, ...thought, calls: uses.map((u) => ({ id: u.id, name: u.name, input: (u.input ?? {}) as Record<string, unknown> })) }
    }
  }

  answer(results: ToolResult[]): void {
    this.messages.push({
      role: 'user',
      content: results.map((x): Anthropic.ToolResultBlockParam => ({ type: 'tool_result', tool_use_id: x.id, content: x.text, ...(x.error ? { is_error: true } : {}) })),
    })
  }
}

/** The models of the account (their ids, newest first as the API lists them). */
export async function anthropicModels(key: string, baseUrl?: string): Promise<string[]> {
  const client = await makeClient(key, baseUrl)
  const out: string[] = []
  for await (const m of client.models.list()) out.push(m.id)
  return out
}
/** An API error in words for the person (the key, the limits, the provider down); the SDK not loaded yet — not its error. */
export function anthropicError(e: unknown): string | undefined {
  const A = sdk
  if (!A) return undefined
  if (e instanceof A.AuthenticationError) return 'Ключ Anthropic не подошёл'
  if (e instanceof A.PermissionDeniedError) return 'Нет доступа к этой модели'
  if (e instanceof A.NotFoundError) return 'Модель не найдена'
  if (e instanceof A.RateLimitError) return 'Лимит запросов Anthropic — попробуйте позже'
  if (e instanceof A.APIConnectionError) return 'Нет связи с Anthropic API'
  if (e instanceof A.APIError) return `Anthropic API ${e.status ?? ''}: ${e.message}`
  return undefined
}
