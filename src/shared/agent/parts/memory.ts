import type { ContextPart } from '../spec/part'
import { WITH_TOOLS } from '../spec/rules'
import { tag } from '../spec/text'

/** The document's AI memory: kept by the agent, or only read. */
export const part: ContextPart = {
  tag: 'memory',
  side: 'system',
  order: 70,
  rules: [
    {
      id: 'doc.memory-keep',
      when: { doc: true, memory: 'write', access: WITH_TOOLS },
      text: '<memory> видят все участники и ИИ, она входит в каждый ход. Узнал важное надолго (цель, договорённости, решения, кто что делает, как работать в документе) или память разошлась с документом — перепиши её: doc_memory.',
    },
    { id: 'doc.memory-read', when: { doc: true, memory: 'read' }, text: '<memory> ведут владелец документа и его ИИ: ты её только читаешь.' },
  ],
  say: ({ p, s }) => (s.memory ? tag('memory', p.memory?.memory?.text || 'пусто', { by: p.memory?.memory?.by }) : ''),
}
