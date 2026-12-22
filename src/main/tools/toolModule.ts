import type { McpTool } from '../mcp'
import type { ToolCtx } from '../mcpTools'
import type { ToolArea } from '../../shared/agent/toolPolicy'
import type { Rule } from '../../shared/agent/spec/rules'

/** A rule of a module's area: said wherever its area is (and the areas in `alsoIn` — its work spans them). */
export interface ModuleRule {
  id: string
  text: string
  alsoIn?: readonly ToolArea[]
}

/**
 * A group of the app's tools as a module: its area, its tools, the rules of working with them — in its own file,
 * found by the app itself (`mcpTools`): a module added is given to the AI with its rules, a module gone takes them along.
 */
export interface ToolModule {
  area: ToolArea
  /** What its tools are for, in a few words: an area is what its modules say (`moduleAreaTitles`). */
  about: string
  tools: (c: ToolCtx) => McpTool[]
  rules?: readonly ModuleRule[]
}

/** A module's rules as the rules of the spec (held where its areas are). */
export const rulesOfModule = (m: ToolModule): Rule[] => (m.rules ?? []).map((r) => ({ id: r.id, text: r.text, when: { area: [m.area, ...(r.alsoIn ?? [])] } }))
