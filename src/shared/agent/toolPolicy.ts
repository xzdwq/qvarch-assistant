import type { AppSection } from '../appSections'
import type { ToolAccess, TurnScope } from './turn'

/** How much a tool's call may change: reads, changes (the person's work — undone by hand), risky (confirmed first). */
export const TOOL_RISKS = ['read', 'write', 'risky'] as const
export type ToolRisk = (typeof TOOL_RISKS)[number]
/** Where a tool is wanted: the core (always), or a section's work. */
export const TOOL_AREAS = ['core', 'work', 'notebook', 'browser', 'http', 'terminal', 'release', 'tools'] as const
export type ToolArea = (typeof TOOL_AREAS)[number]

/** A tool as the policy sees it (an app tool carries these with it). */
export interface ToolMeta {
  name: string
  /** None — a notebook tool (most of the app's ones are). */
  areas?: readonly ToolArea[]
  /** None — by its access: reading is read, the rest — write. A function — by the call's arguments (and what it changes). */
  risk?: ToolRisk | ((args: Record<string, unknown>) => ToolRisk | Promise<ToolRisk>)
}

/** What each area's tools do, a line each (the agent loads an area's tools by its name: `tools_load`). */
export const AREA_BRIEF: Record<ToolArea, string> = {
  core: 'всегда: где пользователь, переход по разделам, база знаний, инструкции',
  work: 'учёт времени: плашки за день, свои задачи, задачи дня, история активности',
  notebook: 'заметки: чтение, правка, создание, запуск, результаты, свойства',
  browser: 'встроенный браузер: вкладки, текст и снимок страницы, клик, ввод, проверки, расширения',
  http: 'HTTP-запросы',
  terminal: 'команды оболочки, SSH, базы данных',
  release: 'релизы',
  tools: 'расписание (cron), экспорт',
}

const areasOf = (t: ToolMeta): readonly ToolArea[] => t.areas ?? ['notebook']
/** A group of tools put in an area (a tool that says its own areas keeps them). */
export const inArea = <T extends Omit<ToolMeta, 'areas'> & { areas?: readonly ToolArea[] }>(area: ToolArea, tools: readonly T[]): T[] => tools.map((t) => (t.areas ? t : { ...t, areas: [area] }))
/** The section's own area (the settings have none). */
const areaOfSection = (s: AppSection): ToolArea | undefined => (s === 'settings' ? undefined : s)

/** The tools of a step: the core, the section's, the areas the agent loaded. No section (outside the app) — all. */
export function activeToolNames(all: readonly ToolMeta[], section: AppSection | undefined, loaded: ReadonlySet<ToolArea>): Set<string> {
  if (!section) return new Set(all.map((t) => t.name))
  const want = new Set<ToolArea>(['core', ...loaded])
  const own = areaOfSection(section)
  if (own) want.add(own)
  return new Set(all.filter((t) => areasOf(t).some((a) => want.has(a))).map((t) => t.name))
}

/** How risky this call is. */
export function riskOf(t: ToolMeta, access: ToolAccess, args: Record<string, unknown>): ToolRisk | Promise<ToolRisk> {
  if (typeof t.risk === 'function') return t.risk(args)
  return t.risk ?? (access === 'read' ? 'read' : 'write')
}

/** A turn that may not ask for risky steps: the tools risky whatever the call are not given at all. */
export const filterForScope = <T extends ToolMeta>(tools: readonly T[], scope: Pick<TurnScope, 'risky'>): T[] => (scope.risky ? [...tools] : tools.filter((t) => t.risk !== 'risky'))
