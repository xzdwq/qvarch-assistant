import type { ContextPart } from '../spec/part'
import { tag } from '../spec/text'
import { messageWords } from './discussion'

/** The message to answer. */
export const part: ContextPart = {
  tag: 'question',
  side: 'prompt',
  order: 60,
  rules: [
    { id: 'answer.question', when: {}, text: 'Отвечай на <question> по существу, на языке обсуждения; <discussion> — контекст: учитывай его, не пересказывай.' },
    {
      id: 'answer.reaction',
      when: { reaction: true },
      text: '<question> — реакция на твоё сообщение вместо слов: это ответ на него. 👍 ✅ ➕ 👌 — да: продолжай то, что предлагал или о чём спрашивал; 👎 ❌ — нет: не делай, коротко спроси, как иначе; ❤ 🔥 🎉 — одобрение сделанного: коротко подтверди, нового не начинай; другое — по смыслу; непонятно — коротко уточни.',
    },
  ],
  say: ({ p }) => {
    const asked = p.messages[p.question]
    return asked ? tag('question', messageWords(asked), { from: asked.name }) : ''
  },
}
