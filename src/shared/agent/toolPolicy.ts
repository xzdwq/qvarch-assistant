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
  /**
   * Always in the model's context (the tool says it of itself): the way to the others (tools_find, tools_load), a link
   * opened, the chat's document and folders, a harness run's own. Every other tool is there only once loaded.
   */
  atHand?: boolean
  /** How the feature it belongs to works: said once when any of its tools is loaded, never in the lists. */
  guide?: { id: string; text: string }
}

export const areasOf = (t: Pick<ToolMeta, 'areas'>): readonly ToolArea[] => t.areas ?? ['notebook']
/** A group of tools put in an area (a tool that says its own areas keeps them). */
export const inArea = <T extends Omit<ToolMeta, 'areas'> & { areas?: readonly ToolArea[] }>(area: ToolArea, tools: readonly T[]): T[] => tools.map((t) => (t.areas ? t : { ...t, areas: [area] }))

/** The tools of a step: the ones always at hand (`atHand`) and the ones the agent loaded. */
export function activeToolNames(all: readonly ToolMeta[], loaded: readonly string[] | ReadonlySet<string>): Set<string> {
  const on = new Set(loaded)
  return new Set(all.filter((t) => t.atHand || on.has(t.name)).map((t) => t.name))
}

/** How risky this call is. */
export function riskOf(t: ToolMeta, access: ToolAccess, args: Record<string, unknown>): ToolRisk | Promise<ToolRisk> {
  if (typeof t.risk === 'function') return t.risk(args)
  return t.risk ?? (access === 'read' ? 'read' : 'write')
}

/** A turn that may not ask for risky steps: the tools risky whatever the call are not given at all. */
export const filterForScope = <T extends ToolMeta>(tools: readonly T[], scope: Pick<TurnScope, 'risky'>): T[] => (scope.risky ? [...tools] : tools.filter((t) => t.risk !== 'risky'))
