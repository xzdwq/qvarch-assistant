import type { ToolArea } from '../toolPolicy'
import type { AreaData } from '../spec/compile'
import type { ContextPart } from '../spec/part'
import { tag } from '../spec/text'

/** The notebook's components, a line each — with the notebook's area (its rules speak of them). */
export const componentsText = (areas: readonly ToolArea[], d: AreaData): string => (areas.includes('notebook') && d.components ? tag('components', d.components) : '')

export const part: ContextPart = {
  tag: 'components',
  side: 'system',
  order: 20,
  say: ({ p }) => componentsText(p.areas ?? [], p.areaData ?? {}),
}
