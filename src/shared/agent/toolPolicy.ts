import type { ToolAccess, TurnScope } from './turn'

/** How much a tool's call may change: reads, changes (the person's work — undone by hand), risky (confirmed first). */
export const TOOL_RISKS = ['read', 'write', 'risky'] as const
export type ToolRisk = (typeof TOOL_RISKS)[number]
/** Where a tool is wanted: the core (always), or a section's work. */
export const TOOL_AREAS = ['core', 'work', 'notebook', 'browser', 'http', 'terminal', 'release'] as const
export type ToolArea = (typeof TOOL_AREAS)[number]

/** A tool as the policy sees it (an app tool carries these with it). */
export interface ToolMeta {
  name: string
  /** None — a notebook tool (most of the app's ones are). */
  areas?: readonly ToolArea[]
  /** None — by its access: reading is read, the rest — write. A function — by the call's arguments (and what it changes). */
  risk?: ToolRisk | ((args: Record<string, unknown>) => ToolRisk | Promise<ToolRisk>)
}

export const areasOf = (t: Pick<ToolMeta, 'areas'>): readonly ToolArea[] => t.areas ?? ['notebook']
/** A group of tools put in an area (a tool that says its own areas keeps them). */
export const inArea = <T extends Omit<ToolMeta, 'areas'> & { areas?: readonly ToolArea[] }>(area: ToolArea, tools: readonly T[]): T[] => tools.map((t) => (t.areas ? t : { ...t, areas: [area] }))

/**
 * The tools always at hand: the way to the others (found — `tools_find`, loaded by name — `tools_load`), a link
 * opened, the chat's document and folders (made only when it has them), a harness run's own. Every other tool is in
 * the model's context only once loaded.
 */
export const ALWAYS_TOOLS = ['tools_find', 'tools_load', 'link_read', 'doc_read', 'doc_section', 'doc_edit', 'doc_memory', 'fs_list', 'fs_find', 'fs_read', 'harness_plan', 'harness_report', 'harness_guides_read'] as const
const ALWAYS: ReadonlySet<string> = new Set(ALWAYS_TOOLS)

/** The tools of a step: the ones always at hand and the ones the agent loaded. */
export function activeToolNames(all: readonly ToolMeta[], loaded: ReadonlySet<string>): Set<string> {
  return new Set(all.filter((t) => ALWAYS.has(t.name) || loaded.has(t.name)).map((t) => t.name))
}

/** How risky this call is. */
export function riskOf(t: ToolMeta, access: ToolAccess, args: Record<string, unknown>): ToolRisk | Promise<ToolRisk> {
  if (typeof t.risk === 'function') return t.risk(args)
  return t.risk ?? (access === 'read' ? 'read' : 'write')
}

/** A turn that may not ask for risky steps: the tools risky whatever the call are not given at all. */
export const filterForScope = <T extends ToolMeta>(tools: readonly T[], scope: Pick<TurnScope, 'risky'>): T[] => (scope.risky ? [...tools] : tools.filter((t) => t.risk !== 'risky'))
