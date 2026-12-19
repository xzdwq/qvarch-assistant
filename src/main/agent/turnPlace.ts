import { appContextText, sameContext, type AppContextSnapshot } from '../../shared/agent/appContext'
import type { ToolSpec } from '../../shared/agent/agentLoop'
import { activeToolNames, type ToolArea } from '../../shared/agent/toolPolicy'
import { turnScope, type TurnRequest } from '../../shared/agent/turn'
import type { McpTool } from '../mcp'

/**
 * Where a turn's owner is as the turn goes (an app chat, its owner's call): told to the agent when it changes, and the
 * tools of each step by it — the core, the section's own, the areas the agent loaded. A document's chat (or someone
 * else's call) — told nothing anew, every tool it may use.
 */
export class TurnPlace {
  /** The areas whose tools the agent loaded (`tools_load`). */
  readonly loaded = new Set<ToolArea>()
  private now: AppContextSnapshot | undefined
  private readonly follows: boolean

  constructor(
    req: TurnRequest,
    private readonly where: () => Promise<AppContextSnapshot>,
  ) {
    this.follows = turnScope(req.caller, req.surface).app
    this.now = req.app
  }

  /** Where the owner is now — when it changed since the agent was told. */
  async news(): Promise<string | undefined> {
    if (!this.follows) return undefined
    const now = await this.where().catch(() => undefined)
    if (!now || sameContext(this.now, now)) return undefined
    this.now = now
    return appContextText(now)
  }

  /** The tools of the next step (none — the ones the session was made with: all). */
  toolsNow(tools: readonly McpTool[]): (() => ToolSpec[]) | undefined {
    if (!this.follows) return undefined
    return () => {
      const on = activeToolNames(tools, this.now?.section, this.loaded)
      return tools.filter((t) => on.has(t.name)).map((t) => ({ name: t.name, description: t.description, schema: t.inputSchema }))
    }
  }
}
