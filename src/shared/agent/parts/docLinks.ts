import type { ContextPart } from '../spec/part'
import { listLines, tag } from '../spec/text'

/** The note's links, each said in a line: what it is and what it points to. */
export const part: ContextPart = {
  tag: 'doc-links',
  side: 'prompt',
  order: 20,
  say: ({ p }) => (p.links.length ? tag('doc-links', listLines(p.links.map((l) => `${l.raw} → ${l.says}`))) : ''),
}
