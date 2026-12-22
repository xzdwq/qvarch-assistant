import type { ContextPart } from '../spec/part'
import { tag } from '../spec/text'

/** The owner's words to the agent (its profile). */
export const part: ContextPart = {
  tag: 'owner-instructions',
  side: 'system',
  order: 80,
  say: ({ p }) => (p.instructions ? tag('owner-instructions', p.instructions) : ''),
}
