import { runAgentLoop, type ModelSession, type ModelTrace, type ToolSpec, type TraceLine } from '../../shared/agent/agentLoop'
import type { Pack } from '../../shared/agent/contextPack'
import type { ToolAccessMode } from '../../shared/agent/spec/rules'
import { parseEnvLines } from '../../shared/agent/agentEnv'
import { baseUrlOf, headersOf, modelOf, sessionHeaderOf, type AgentProfile } from '../../shared/agent/profiles'
import { AGENT_PROVIDERS, type AgentProtocol } from '../../shared/agent/providers'
import type { ThinkSend } from '../../shared/agent/thinkJson'
import type { TurnUsage } from '../../shared/agent/usage'
import { CLAUDE_CODE_RULES, type AgentRuleFile } from '../../shared/agent/placeRules'
import type { McpHost } from '../ipc/mcpIpc'
import type { McpTool } from '../mcp'
import { callerOf } from './toolCaller'
import { ClaudePlainSession, claudeCodeTurn, claudeVersion } from './claudeCode'
import { anthropicError, anthropicModels, AnthropicSession } from './sessions/anthropicSession'
import { harnessTurn, type RemoteTool, type RemoteToolBegun } from './sessions/harnessSession'
import { openAiModels, OpenAiSession } from './sessions/openaiSession'

/**
 * How each protocol runs an agent's turn (Claude Code, the Messages API, Chat Completions, a harness elsewhere): its
 * session made of the profile, its events told one way — the model's steps, the tools begun and ended.
 */

/** What a turn of one protocol is given. */
export interface TurnRun {
  /** The folders of the computer the chat was given (its owner's call only). */
  places: string[]
  profile: AgentProfile
  key?: string
  pack: Pack
  tools: McpTool[]
  signal: AbortSignal
  /** Each tool call as it is made (the window shows the agent working). */
  onTrace: (t: TraceLine) => void
  /** What the turn's requests say of reasoning (none — as the model does). */
  think?: ThinkSend
  /** Each step of the model: its reasoning, its words. */
  onModel: (m: ModelTrace) => void
  /** A tool run outside our loop (a harness elsewhere, Claude Code's own), as it told (its trajectory's steps). */
  onRemoteTool: (t: RemoteTool) => void
  /** …begun. */
  onRemoteBegun: (t: RemoteToolBegun) => void
  /** The turn's clock: ms from its start (a step told from outside is timed by it). */
  clock: () => number
  /** The conversation's id at a harness (each chat and agent its own). */
  session: string
  /** What is new before each answer to the model (our loop only: a provider with its own loop is not told). */
  beforeAnswer?: () => Promise<string | undefined>
  /** The tools of each step (our loop only; none — all of `tools`). */
  toolsNow?: () => ToolSpec[]
}
/** A tool run outside our loop, told: a step of the trajectory and a line of the chat's steps. */
const toldTool = (r: TurnRun) => (t: RemoteTool) => {
  r.onRemoteTool(t)
  r.onTrace({ tool: t.name, args: (t.args ?? '').slice(0, 160), ok: !t.failed, result: (t.result ?? '').slice(0, 160) })
}
/** How each protocol runs a turn, lists its models, says its errors (the compiler checks none is missing). */
interface ProtocolRunner {
  /** How its model has our tools: loaded by it step by step (our loop), all at once (Claude Code), none (tools of its own). */
  access: ToolAccessMode
  /** Its loop is ours: news (a message written meanwhile, where the person is) reach the model between its steps. */
  takesNews?: boolean
  /** The rule files of a project it reads by itself in the chat's folders (not given to it again). */
  ownRules?: readonly AgentRuleFile[]
  /** A session of one step without tools (the long discussion summed up by the agent's own model; none — not folded). */
  plain?(p: AgentProfile, key: string | undefined, system: string, prompt: string): ModelSession
  turn(r: TurnRun, host: McpHost): Promise<{ text: string; note?: string; usage?: TurnUsage }>
  models(p: AgentProfile, key?: string): Promise<string[]>
  error(e: unknown): string | undefined
}
const specs = (tools: McpTool[]): ToolSpec[] => tools.map((t) => ({ name: t.name, description: t.description, schema: t.inputSchema }))
/** An answer with what its session has to say besides. */
const withNotes = <T extends { note?: string }>(out: T, said?: string): T => (said ? { ...out, note: [out.note, said].filter(Boolean).join('; ') } : out)
const needKey = (p: AgentProfile, key?: string): string => {
  if (!key && AGENT_PROVIDERS[p.provider].key === 'required') throw new Error(`Нет ключа для «${p.name}» — укажите его в Настройках → ИИ-агенты`)
  return key ?? ''
}

export const RUNNERS: Record<AgentProtocol, ProtocolRunner> = {
  'claude-code': {
    // (its tools are listed by the MCP server whole: no search, no loading)
    access: 'all',
    ownRules: CLAUDE_CODE_RULES,
    async turn(r, host) {
      if (!host.mcp.info().listening) throw new Error('MCP-сервер Qvarch выключен — включите его (Настройки → ИИ-агенты): через него Claude Code работает с приложением')
      // (each call of a tool is seen here: the server serves the turn's own tools)
      const traced = r.tools.map((t) => ({
        ...t,
        run: async (a: Record<string, unknown>) => {
          try {
            const out = await t.run(a)
            r.onTrace({ tool: t.name, args: JSON.stringify(a).slice(0, 160), ok: true, result: out.slice(0, 160) })
            return out
          } catch (e) {
            r.onTrace({ tool: t.name, args: JSON.stringify(a).slice(0, 160), ok: false, result: (e as Error).message.slice(0, 160) })
            throw e
          }
        },
      }))
      const open = host.mcp.openTurn(() => traced)
      try {
        // (the chat's folders first: it works in the first one; the profile's project besides)
        const [project, ...dirs] = [...r.places, ...(r.profile.project ? [r.profile.project] : [])]
        // (its own Read / Grep / Glob seen too: the chat's steps and the journal show what it read)
        return await claudeCodeTurn({ system: r.pack.system, prompt: r.pack.prompt, model: r.profile.model || undefined, project, dirs, env: parseEnvLines(r.profile.env), mcp: { url: open.url, token: open.token }, signal: r.signal, ...(r.think ? { settings: r.think.json } : {}), told: { onModel: r.onModel, onBegun: r.onRemoteBegun }, onTool: toldTool(r), clock: r.clock })
      } finally {
        open.close()
      }
    },
    async models() {
      // (found and starting — the aliases it takes; the model itself is Claude Code's choice when none is given)
      await claudeVersion()
      return ['sonnet', 'opus', 'haiku']
    },
    plain: (p, _key, system, prompt) => new ClaudePlainSession({ system, prompt, model: p.model || undefined, env: parseEnvLines(p.env) }),
    error: () => undefined,
  },
  anthropic: {
    access: 'lazy',
    takesNews: true,
    plain: (p, key, system, prompt) => new AnthropicSession({ key: needKey(p, key), baseUrl: baseUrlOf(p), model: modelOf(p), system, prompt, tools: [] }),
    async turn(r) {
      const session = new AnthropicSession({ key: needKey(r.profile, r.key), baseUrl: baseUrlOf(r.profile), model: modelOf(r.profile), system: r.pack.system, prompt: r.pack.prompt, tools: specs(r.tools), think: r.think })
      const out = await runAgentLoop({ session, callTool: callerOf(r.tools), signal: r.signal, onTrace: r.onTrace, onModel: r.onModel, beforeAnswer: r.beforeAnswer, toolsNow: r.toolsNow })
      return withNotes(out, session.thinkNote)
    },
    models: (p, key) => anthropicModels(needKey(p, key), baseUrlOf(p)),
    error: anthropicError,
  },
  openai: {
    access: 'lazy',
    takesNews: true,
    plain: (p, key, system, prompt) => new OpenAiSession({ baseUrl: baseUrlOf(p) ?? '', key: needKey(p, key) || undefined, headers: AGENT_PROVIDERS[p.provider].headers, model: modelOf(p), system, prompt, tools: [] }),
    async turn(r) {
      const p = r.profile
      if (!modelOf(p)) throw new Error(`Не выбрана модель для «${p.name}»`)
      const session = new OpenAiSession({ baseUrl: baseUrlOf(p) ?? '', key: needKey(p, r.key) || undefined, headers: AGENT_PROVIDERS[p.provider].headers, model: modelOf(p), system: r.pack.system, prompt: r.pack.prompt, tools: specs(r.tools), think: r.think, quiet: AGENT_PROVIDERS[p.provider].think?.off })
      const out = await runAgentLoop({ session, callTool: callerOf(r.tools), signal: r.signal, onTrace: r.onTrace, onModel: r.onModel, beforeAnswer: r.beforeAnswer, toolsNow: r.toolsNow })
      return withNotes(out, session.toolless ? 'модель без инструментов — ответ только по контексту' : session.thinkNote)
    },
    models: (p, key) => {
      const base = baseUrlOf(p)
      if (!base) throw new Error('Укажите адрес сервера')
      return openAiModels({ baseUrl: base, key: key || undefined, headers: AGENT_PROVIDERS[p.provider].headers })
    },
    error: () => undefined,
  },
  harness: {
    access: 'none',
    async turn(r) {
      const p = r.profile
      const base = baseUrlOf(p)
      if (!base) throw new Error(`Укажите адрес агента «${p.name}» (до /v1)`)
      const live = toldTool(r)
      return harnessTurn({
        baseUrl: base,
        key: needKey(p, r.key) || undefined,
        headers: { ...AGENT_PROVIDERS[p.provider].headers, ...headersOf(p) },
        model: modelOf(p),
        system: r.pack.system,
        prompt: r.pack.prompt,
        sessionHeader: sessionHeaderOf(p),
        sessionId: r.session,
        toolEvent: AGENT_PROVIDERS[p.provider].toolEvent,
        signal: r.signal,
        onTool: live,
        onToolBegun: r.onRemoteBegun,
        onModel: r.onModel,
        extra: r.think?.json,
      })
    },
    models: (p, key) => {
      const base = baseUrlOf(p)
      if (!base) throw new Error('Укажите адрес агента (до /v1)')
      return openAiModels({ baseUrl: base, key: key || undefined, headers: { ...AGENT_PROVIDERS[p.provider].headers, ...headersOf(p) } })
    },
    error: () => undefined,
  },
}
