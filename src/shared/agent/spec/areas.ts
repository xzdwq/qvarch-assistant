import type { AppSection, SectionSaid } from '../../appSections'
import { featuresLine } from '../featureAi'
import { areasOf, TOOL_AREAS, type ToolArea, type ToolMeta } from '../toolPolicy'

/**
 * The app as the agent knows it — from the modules, nothing listed by hand: each area — what its tool modules say
 * (`moduleAreaTitles` in main) and the tools there are, each section of the window — as its module says itself.
 */

/** What each area is, in a few words: its modules' (an area no module is in has none). */
export type AreaTitles = Partial<Record<ToolArea, string>>

/** What the app's modules say of themselves: the areas (their tool modules), the window's sections. */
export interface AppSaid {
  titles: AreaTitles
  sections: readonly SectionSaid[]
}

/** The features of the sections done with an area's tools (the browser's panels), in a line. */
const areaFeatures = (a: ToolArea, sections: readonly SectionSaid[]): string =>
  sections
    .flatMap(({ ai }) => ('area' in ai && ai.area === a && ai.features ? [`панели: ${featuresLine(ai.features)}`] : []))
    .join('; ')

/** What each area has, in a line: what it is, its tools by name, its sections' features, what the app adds (the notebook's component kinds). */
export type AreaContents = Record<ToolArea, string>
export function areaContents(tools: readonly ToolMeta[], said: AppSaid, extra: Partial<Record<ToolArea, string>> = {}): AreaContents {
  const line = (a: ToolArea) => {
    const names = tools.filter((t) => areasOf(t).includes(a)).map((t) => t.name)
    return [said.titles[a] ?? '', names.length ? `инструменты: ${names.join(', ')}` : '', areaFeatures(a, said.sections), extra[a] ?? ''].filter(Boolean).join('; ')
  }
  return Object.fromEntries(TOOL_AREAS.map((a) => [a, line(a)])) as AreaContents
}

/** What a section offers the agent, in a line (an area's — what it has, given; else its name; its own features; why nothing). */
export const sectionBrief = (s: SectionSaid, contents?: AreaContents): string => {
  const ai = s.ai
  if ('area' in ai) return contents?.[ai.area] ?? `область ${ai.area}`
  return 'features' in ai ? featuresLine(ai.features) : ai.none
}
/** The area a section's work is done with (none — the person's own section, or a section no module says). */
export const sectionArea = (sections: readonly SectionSaid[], id: AppSection): ToolArea | undefined => {
  const ai = sections.find((s) => s.id === id)?.ai
  return ai && 'area' in ai ? ai.area : undefined
}
