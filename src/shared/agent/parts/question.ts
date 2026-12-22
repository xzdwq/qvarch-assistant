import type { ContextPart } from '../spec/part'
import { tag } from '../spec/text'
import { messageWords } from './discussion'

/** The message to answer. */
export const part: ContextPart = {
  tag: 'question',
  side: 'prompt',
  order: 60,
  rules: [{ id: 'answer.question', when: {}, text: 'Отвечай на <question> по существу, на языке обсуждения; <discussion> — контекст: учитывай его, не пересказывай.' }],
  say: ({ p }) => {
    const asked = p.messages[p.question]
    return asked ? tag('question', messageWords(asked), { from: asked.name }) : ''
  },
}
