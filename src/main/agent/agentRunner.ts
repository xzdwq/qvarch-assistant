import { runAgentLoop, type ModelTrace, type ToolSpec, type TraceLine } from '../../shared/agent/agentLoop'
import { buildPack, type Pack } from '../../shared/agent/contextPack'
import { parseEnvLines } from '../../shared/agent/agentEnv'
import { baseUrlOf, headersOf, modelOf, sessionHeaderOf, type AgentProfile } from '../../shared/agent/profiles'
import { AGENT_PROVIDERS, type AgentProtocol } from '../../shared/agent/providers'
import type { TurnAnswer, TurnRequest } from '../../shared/agent/turn'
import type { TurnUsage } from '../../shared/agent/usage'
import { TOUCHES_MAX, touchesOf, type Touch } from '../../shared/agent/touches'
import type { AppContext } from '../app/appContext'
import type { McpHost } from '../ipc/mcpIpc'
import type { McpTool } from '../mcp'
import { qvarchTools } from '../mcpTools'
import { componentsBrief } from '../../notebook/blocks/catalog'
import type { AgentStore } from './agentStore'
import { TurnTrajectory } from './turnTrajectory'
import type { TurnLogStore } from './turnLogStore'
import { claudeCodeTurn, claudeVersion } from './claudeCode'
import { anthropicError, anthropicModels, AnthropicSession } from './sessions/anthropicSession'
import { harnessTurn, type RemoteTool } from './sessions/harnessSession'
import { openAiModels, OpenAiSession } from './sessions/openaiSession'
import { turnTools } from './turnTools'
import { modelMask } from './modelMask'
import { HarnessTurn, harnessGuarded } from './harnessTools'
import type { HarnessGuide } from '../../shared/agent/harness/guides'
import { existingNote, notePathOf, plannedNote } from '../../shared/agent/notePaths'
import { filesOf } from '../../shared/vault'

/** What a turn of one protocol is given. */
interface TurnRun {
  profile: AgentProfile
  key?: string
  pack: Pack
  tools: McpTool[]
  signal: AbortSignal
  /** Each tool call as it is made (the window shows the agent working). */
  onTrace: (t: TraceLine) => void
  /** Each step of the model (the turn's trajectory; a provider that runs its own loop — none). */
  onModel: (m: ModelTrace) => void
  /** A tool of a harness elsewhere, as it told (its trajectory's steps). */
  onRemoteTool: (t: RemoteTool) => void
  /** The conversation's id at a harness (each chat and agent its own). */
  session: string
}
/** How each protocol runs a turn, lists its models, says its errors (the compiler checks none is missing). */
interface ProtocolRunner {
  /** It works with tools of its own (a harness elsewhere): it is not told of ours. */
  ownTools?: boolean
  turn(r: TurnRun, host: McpHost): Promise<{ text: string; note?: string; usage?: TurnUsage }>
  models(p: AgentProfile, key?: string): Promise<string[]>
  error(e: unknown): string | undefined
}
/** The pack as the model reads it: the notes' hidden values masked in the note, the discussion, the rules. */
const masked = (p: Pack): Pack => ({ ...p, system: modelMask.text(p.system), prompt: modelMask.text(p.prompt) })
const specs = (tools: McpTool[]): ToolSpec[] => tools.map((t) => ({ name: t.name, description: t.description, schema: t.inputSchema }))
/** The loop's tool call: the tool by its name (an unknown one — said to the model). */
const callerOf = (tools: McpTool[]) => async (c: { name: string; input: Record<string, unknown> }) => {
  const t = tools.find((x) => x.name === c.name)
  if (!t) throw new Error(`Нет инструмента ${c.name}`)
  return t.run(c.input)
}
/** The turn's tools, each call's touches kept (whatever runs them: the loop, Claude Code through MCP). */
function touchedBy(into: Touch[], doc: string, tools: McpTool[]): McpTool[] {
  let step = 0
  return tools.map((t) => ({
    ...t,
    run: async (a: Record<string, unknown>) => {
      const at = step++
      try {
        const out = await t.run(a)
        into.push(...touchesOf(t.name, a, doc, true, at))
        return out
      } catch (e) {
        into.push(...touchesOf(t.name, a, doc, false, at))
        throw e
      }
    },
  }))
}
const needKey = (p: AgentProfile, key?: string): string => {
  if (!key && AGENT_PROVIDERS[p.provider].key === 'required') throw new Error(`Нет ключа для «${p.name}» — укажите его в Настройках → ИИ-агенты`)
  return key ?? ''
}

const RUNNERS: Record<AgentProtocol, ProtocolRunner> = {
  'claude-code': {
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
        return await claudeCodeTurn({ system: r.pack.system, prompt: r.pack.prompt, model: r.profile.model || undefined, project: r.profile.project, env: parseEnvLines(r.profile.env), mcp: { url: open.url, token: open.token }, signal: r.signal })
      } finally {
        open.close()
      }
    },
    async models() {
      // (found and starting — the aliases it takes; the model itself is Claude Code's choice when none is given)
      await claudeVersion()
      return ['sonnet', 'opus', 'haiku']
    },
    error: () => undefined,
  },
  anthropic: {
    async turn(r) {
      const session = new AnthropicSession({ key: needKey(r.profile, r.key), baseUrl: baseUrlOf(r.profile), model: modelOf(r.profile), system: r.pack.system, prompt: r.pack.prompt, tools: specs(r.tools) })
      return runAgentLoop({ session, callTool: callerOf(r.tools), signal: r.signal, onTrace: r.onTrace, onModel: r.onModel })
    },
    models: (p, key) => anthropicModels(needKey(p, key), baseUrlOf(p)),
    error: anthropicError,
  },
  openai: {
    async turn(r) {
      const p = r.profile
      if (!modelOf(p)) throw new Error(`Не выбрана модель для «${p.name}»`)
      const session = new OpenAiSession({ baseUrl: baseUrlOf(p) ?? '', key: needKey(p, r.key) || undefined, headers: AGENT_PROVIDERS[p.provider].headers, model: modelOf(p), system: r.pack.system, prompt: r.pack.prompt, tools: specs(r.tools) })
      const out = await runAgentLoop({ session, callTool: callerOf(r.tools), signal: r.signal, onTrace: r.onTrace, onModel: r.onModel })
      return session.toolless ? { ...out, note: [out.note, 'модель без инструментов — ответ только по контексту'].filter(Boolean).join('; ') } : out
    },
    models: (p, key) => {
      const base = baseUrlOf(p)
      if (!base) throw new Error('Укажите адрес сервера')
      return openAiModels({ baseUrl: base, key: key || undefined, headers: AGENT_PROVIDERS[p.provider].headers })
    },
    error: () => undefined,
  },
  harness: {
    ownTools: true,
    async turn(r) {
      const p = r.profile
      const base = baseUrlOf(p)
      if (!base) throw new Error(`Укажите адрес агента «${p.name}» (до /v1)`)
      const live = (t: RemoteTool) => {
        r.onRemoteTool(t)
        r.onTrace({ tool: t.name, args: (t.args ?? '').slice(0, 160), ok: !t.failed, result: (t.result ?? '').slice(0, 160) })
      }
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

/**
 * This person's agents at work: a turn asked by the window (a chat called the agent) — its context built, its tools
 * given by who called it, the model of its profile run; one may be stopped.
 */
export class AgentRunner {
  private readonly turns = new Map<string, AbortController>()
  constructor(
    private readonly app: AppContext,
    private readonly host: McpHost,
    private readonly store: AgentStore,
    /** The harness's instructions now (a harness turn reads and plans by them). */
    private readonly guides: () => HarnessGuide[],
    /** The turns' full records (on this computer only). */
    private readonly logs: TurnLogStore,
  ) {}

  async run(req: TurnRequest): Promise<TurnAnswer> {
    const profile = this.store.profile(req.profile)
    if (!profile) return { text: '', trace: [], error: 'Этого ИИ больше нет в настройках' }
    const runner = RUNNERS[AGENT_PROVIDERS[profile.provider].protocol]
    const ac = new AbortController()
    this.turns.get(req.turn)?.abort()
    this.turns.set(req.turn, ac)
    const trace: TraceLine[] = []
    /** What the turn's calls touched (their arguments whole — the journal's graph is drawn from them). */
    const touches: Touch[] = []
    /** The turn step by step (the journal's trajectory). */
    const traj = new TurnTrajectory()
    const t0 = Date.now()
    /** What the model was given (kept whole in the turn's own record, on this computer only). */
    let given: { system: string; prompt: string } = { system: '', prompt: '' }
    const answer = (a: Omit<TurnAnswer, 'trace' | 'touches' | 'steps'>): TurnAnswer => {
      const steps = traj.ended(a.text, a.error)
      this.logs.save({ id: req.turn, at: t0, ...given, steps })
      return { ...a, trace, ...(touches.length ? { touches: touches.slice(0, TOUCHES_MAX) } : {}), steps }
    }
    try {
      // an agent writes in the background (the note one is in never switches), its lines marked as its
      const ui = <T>(op: string, args: Record<string, unknown>) => this.host.toolCtx.ui<T>(op, { ...args, quiet: true, by: { turn: req.turn, name: req.agentName } })
      const vault = this.app.vault
      // a harness turn: its plan and report tools (what they give goes back to the window, which leads the run)
      const files = () => filesOf(vault.tree())
      const harness = req.harness ? new HarnessTurn(this.guides(), (p) => plannedNote(p, files())) : undefined
      // (a run's path as note_run finds it: a name alone too — the guard is not passed by a short name)
      const runNote = (p: string) => {
        const r = existingNote(p, files())
        return 'path' in r ? r.path : notePathOf(p)
      }
      const own = turnTools({
        req,
        profile,
        base: qvarchTools({ ...this.host.toolCtx, ui }),
        tree: () => vault.tree(),
        search: (q) => vault.search(q),
        related: (p) => vault.related(p).related,
        mkdir: (dir, name) => vault.create(dir, 'folder', name),
        ui,
      })
      // (every answer the model reads masked — the turn's own tools too, not only the app's)
      const tools = touchedBy(touches, req.doc?.path ?? '', traj.timed(modelMask.tools([...(req.harness?.checks?.length ? harnessGuarded(own, req.harness.checks, runNote) : own), ...(harness?.tools() ?? [])])))
      const pack = masked(buildPack({ agentName: req.agentName, owner: req.owner, instructions: profile.instructions, doc: req.doc, links: req.links, folder: req.folder, messages: req.messages, question: req.question, budget: AGENT_PROVIDERS[profile.provider].budget, tools: !runner.ownTools, components: componentsBrief(), ...(req.memory ? { memory: req.memory } : {}), ...(req.harness ? { harness: req.harness.system } : {}) }))
      given = { system: pack.system, prompt: pack.prompt }
      traj.given(pack, Date.now() - t0, req.messages[req.question]?.text ?? '', { memory: !!req.memory?.memory, links: req.links.length, messages: req.messages.length })
      const out = await runner.turn({ profile, key: this.store.key(profile.id), pack, tools, signal: ac.signal, onTrace: (t) => void trace.push(t), onModel: (m) => traj.model(m), onRemoteTool: (t) => traj.remote(t), session: `qvarch-${req.room}-${profile.id}` }, this.host)
      const said = harness ? harness.ended(out.text) : { text: out.text }
      return answer({ text: said.text, ...(out.note ? { note: out.note } : {}), ...(said.harness ? { harness: said.harness } : {}), ...(out.usage ? { usage: out.usage } : {}) })
    } catch (e) {
      if (ac.signal.aborted) return answer({ text: '', error: 'Остановлено', stopped: true })
      return answer({ text: '', error: runner.error(e) ?? (e instanceof Error ? e.message : String(e)) })
    } finally {
      if (this.turns.get(req.turn) === ac) this.turns.delete(req.turn)
    }
  }
  stop(turn: string): void {
    this.turns.get(turn)?.abort()
  }
  stopAll(): void {
    for (const ac of this.turns.values()) ac.abort()
  }
  /** The models a profile may run (checks the connection and the key on the way). */
  async models(profileId: string): Promise<string[]> {
    const p = this.store.profile(profileId)
    if (!p) throw new Error('Профиль не найден')
    const runner = RUNNERS[AGENT_PROVIDERS[p.provider].protocol]
    try {
      return await runner.models(p, this.store.key(p.id))
    } catch (e) {
      throw new Error(runner.error(e) ?? (e instanceof Error ? e.message : String(e)))
    }
  }
}
