import type { ToolArea } from '../toolPolicy'
import type { TurnMode } from '../harness/model'
import type { AreaContents, AreaTitles } from './areas'
import type { SectionSaid } from '../../appSections'
import { partRules } from './contextParts'
import { OUTSIDE_RULES, TURN_RULES, type Rule, type SpecSurface, type ToolAccessMode, type When } from './rules'
import { linkFormatsText } from '../parts/linkFormats'
import { componentsText } from '../parts/components'
import { parts, tag } from './text'

/**
 * The turn's state → its rules: the turn's own protocol, the parts' (`parts/*.ts`) and the areas' (the tool modules)
 * that hold in it. One way to say anything to the model: a part is data or rules; a rule names the part it is about.
 */

/** What decides the rules of a turn. */
export interface SpecState {
  surface: SpecSurface
  access: ToolAccessMode
  /** The areas whose rules hold (`ruleAreas`). */
  areas: readonly ToolArea[]
  doc: boolean
  /** The document still has the name it was made with. */
  untitledDoc?: boolean
  /** The question is a reaction put on the agent's message. */
  reaction?: boolean
  /** Something was written in the chat after the question. */
  later?: boolean
  places: boolean
  projectRules: boolean
  memory?: 'write' | 'read'
  guides: boolean
  chatDocs: boolean
  /** A harness turn: its mode (none — a turn of the chat). */
  harness?: TurnMode
  /** The harness's note has rules of its work. */
  workRules?: boolean
}

/** A rule holds in this state: every condition it has fits. */
export function holds(w: When, s: SpecState): boolean {
  if (w.surface !== undefined && w.surface !== s.surface) return false
  if (w.access && !w.access.includes(s.access)) return false
  if (w.area && !w.area.some((a) => s.areas.includes(a))) return false
  if (w.doc !== undefined && w.doc !== s.doc) return false
  if (w.untitledDoc !== undefined && w.untitledDoc !== !!s.untitledDoc) return false
  if (w.reaction !== undefined && w.reaction !== !!s.reaction) return false
  if (w.later !== undefined && w.later !== !!s.later) return false
  if (w.places !== undefined && w.places !== s.places) return false
  if (w.projectRules !== undefined && w.projectRules !== s.projectRules) return false
  if (w.memory !== undefined && w.memory !== s.memory) return false
  if (w.guides !== undefined && w.guides !== s.guides) return false
  if (w.chatDocs !== undefined && w.chatDocs !== s.chatDocs) return false
  if (w.harness === false && s.harness) return false
  if (w.harness && !(s.harness && w.harness.includes(s.harness))) return false
  if (w.workRules !== undefined && w.workRules !== !!s.workRules) return false
  return true
}
/** The rules besides the areas': the turn's protocol and the parts'. */
export const generalRules = (): Rule[] => [...TURN_RULES, ...partRules()]
/** The turn's rules: the general ones and the areas' (from the tool modules) that hold in its state. */
export const rulesFor = (s: SpecState, areaRuleSet: readonly Rule[] = []): Rule[] => [...generalRules(), ...areaRuleSet].filter((r) => holds(r.when, s))

/** An area's rules alone (the tools of an area loaded: its rules come with them). */
export const areaRules = (areas: readonly ToolArea[], areaRuleSet: readonly Rule[] = []): Rule[] => areaRuleSet.filter((r) => r.when.area?.some((a) => areas.includes(a)))

/**
 * The areas as the app has them, from its modules: what each area is (its modules' words), what it has, the notebook's
 * components (a line each), the areas' rules (each lives with its tools' module).
 */
export interface AreaData {
  titles?: AreaTitles
  /** The window's sections, as their modules say (the app's chat is told of them). */
  sections?: readonly SectionSaid[]
  areas?: AreaContents
  components?: string
  rules?: readonly Rule[]
}

/** What the MCP server tells a turn of ours: its rules are in the turn's system part already. */
export const MCP_TURN_INSTRUCTIONS = 'Инструменты приложения Qvarch для этого хода; как с ними работать — в правилах хода (<rules>).'
/** What it tells a client from outside the app: what Qvarch is, the rules of its tools' areas and of links. */
export function mcpOutsideInstructions(areas: readonly ToolArea[], data: AreaData = {}): string {
  const outside = generalRules().filter((r) => OUTSIDE_RULES.includes(r.id))
  const said = areas.filter((a) => a !== 'core').map((a) => `${a} — ${data.titles?.[a] ?? a}`)
  return parts(`Инструменты приложения Qvarch по областям: ${said.join('; ')}.`, rulesText([...outside, ...areaRules(areas, data.rules)]), linkFormatsText(), componentsText(areas, data))
}

/**
 * The areas whose rules a turn starts with: all the areas of the tools it was given (it has them all at once); found
 * and loaded by it — the section the person is in and the notebook with a document (the rest come with `tools_load`);
 * no tools — none.
 */
export function ruleAreas(access: ToolAccessMode, o: { doc: boolean; section?: ToolArea; given: readonly ToolArea[] }): ToolArea[] {
  const at: Record<ToolAccessMode, () => ToolArea[]> = {
    all: () => [...o.given],
    lazy: () => [...(o.section ? [o.section] : []), ...(o.doc ? (['notebook'] as const) : [])],
    none: () => [],
  }
  return [...new Set(at[access]())]
}

const ruleLine = (r: Rule) => `<r id="${r.id}">${r.text}</r>`
/** The group a rule is said in: an area's, the harness protocol, or the general ones (none). */
function groupOf(r: Rule): { key: string; say: (lines: string) => string } {
  if (r.when.area) {
    const name = r.when.area.join(' ')
    return { key: `area:${name}`, say: (lines) => tag('area', lines, { name }) }
  }
  if (r.when.harness) return { key: 'harness', say: (lines) => tag('harness-protocol', lines) }
  return { key: '', say: (lines) => lines }
}
/**
 * The rules as the model reads them: a line each, its id kept (they are referred to by it); the general ones first,
 * then each area's under its name and the harness protocol (the work they are for seen at once).
 */
export function rulesText(rules: readonly Rule[]): string {
  const groups = new Map<string, { say: (lines: string) => string; list: Rule[] }>()
  for (const r of rules) {
    const g = groupOf(r)
    const had = groups.get(g.key)
    if (had) had.list.push(r)
    else groups.set(g.key, { say: g.say, list: [r] })
  }
  const said = [...groups.values()].map((g) => g.say(g.list.map(ruleLine).join('\n')))
  return tag('rules', said.join('\n'))
}
