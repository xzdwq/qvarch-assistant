import type { ContextPart } from '../spec/part'
import { tag } from '../spec/text'
import { laterOf } from './discussion'

/**
 * What was written after the message to answer while it waited its turn: a message sent to an agent at work is
 * answered after that work, so the work's own answer stands later in the chat than the question.
 */
export const part: ContextPart = {
  tag: 'later',
  side: 'prompt',
  order: 55,
  rules: [
    {
      id: 'answer.later',
      when: { later: true },
      text: '<later> — написано в чате уже после <question>, пока он ждал очереди: учитывай как случившееся. Сообщения от твоего имени там — твоя работа: не говори, что не делал её, и не повторяй; расходится с тем, о чём просит <question>, — скажи прямо. Отвечай на <question>: на другие сообщения из <later> отдельно не отвечай.',
    },
  ],
  say: ({ p }) => tag('later', laterOf(p).text),
}
