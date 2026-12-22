import type { ContextPart } from '../spec/part'
import { tag } from '../spec/text'

/** The notes and files beside the document. */
export const part: ContextPart = {
  tag: 'beside',
  side: 'prompt',
  order: 30,
  say: ({ p }) => (p.folder.length ? tag('beside', p.folder.join(', ')) : ''),
}
