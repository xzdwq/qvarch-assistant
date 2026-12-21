import { appContextText, sameContext, type AppContextSnapshot } from '../../shared/agent/appContext'
import type { ToolSpec } from '../../shared/agent/agentLoop'
import { activeToolNames } from '../../shared/agent/toolPolicy'
import { turnScope, type TurnRequest } from '../../shared/agent/turn'
import type { McpTool } from '../mcp'

/**
 * Where a turn's owner is as the turn goes (an app chat, its owner's call): told to the agent when it changes. The
 * tools of each step: the ones always at hand and the ones the agent found and loaded (`tools_find` → `tools_load`)
 * — the rest cost the model nothing until wanted.
 */
export class TurnPlace {
  /** The tools the agent loaded (`tools_load`). */
  readonly loaded = new Set<string>()
  /** Every tool of the turn (set once they are made). */
  catalog: readonly McpTool[] = []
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

  /** The tools of the next step. */
  toolsNow(tools: readonly McpTool[]): () => ToolSpec[] {
    return () => {
      const on = activeToolNames(tools, this.loaded)
      return tools.filter((t) => on.has(t.name)).map((t) => ({ name: t.name, description: t.description, schema: t.inputSchema }))
    }
  }
}
