import { vi } from 'vitest'
import { qvarchTools, type ToolCtx } from '../../src/main/mcpTools'
import { turnTools } from '../../src/main/agent/turnTools'
import { placeTools } from '../../src/main/agent/placeTools'
import { guidesReadTool } from '../../src/main/agent/harnessTools'
import { HARNESS_PLAN_TOOL, HARNESS_REPORT_TOOL } from '../../src/shared/agent/harness/tools'
import type { TurnRequest } from '../../src/shared/agent/turn'
import type { AgentProfile } from '../../src/shared/agent/profiles'
import type { McpTool } from '../../src/main/mcp'

/** Where the folders' tools are tried (any path: they are only listed). */
export const SOME_PLACE = 'C:/work'

/** Every tool an agent can be given: the app's, a turn's own (the owner's, in a panel chat with a document), the folders', the harness's. */
export function everyTool(): McpTool[] {
  const req = { room: 'r1', agent: 'a1', caller: 'owner', surface: 'app', links: [], doc: { path: 'Папка/Заметка.md' } } as unknown as TurnRequest
  const turn = turnTools({
    req,
    turnDoc: { path: 'Папка/Заметка.md' },
    profile: {} as AgentProfile,
    base: qvarchTools({} as ToolCtx),
    tree: () => [],
    kb: () => [],
    graph: () => new Map(),
    related: () => [],
    mkdir: () => '',
    ui: vi.fn(),
  })
  const harness = [HARNESS_PLAN_TOOL, HARNESS_REPORT_TOOL].map((t) => ({ ...t, access: 'read' as const, run: async () => '' }))
  return [...turn, ...placeTools([SOME_PLACE]), guidesReadTool(() => []), ...harness]
}
