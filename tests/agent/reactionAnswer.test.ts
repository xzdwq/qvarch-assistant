import { describe, expect, it } from 'vitest'
import { buildPack, type PackMessage } from '../../src/shared/agent/contextPack'
import { reactionsLine, type ChatMessage } from '../../src/shared/transport/chat'
import { askerOf, reactionCall, reactionKey, reactionsPut } from '../../src/shared/agent/trigger'

const ME = 'dev-me'
const ANNA = { id: 'dev-anna', name: 'Анна' }
const AI = { id: `${ME}:p1`, name: 'ИИ', owner: ME }
const msg = (seq: number, o: Partial<ChatMessage> = {}): ChatMessage => ({ room: 'r', seq, id: `m${seq}`, author: { id: ME, name: 'Я' }, at: seq, text: `t${seq}`, ...o }) as ChatMessage
const aiAnswer = (seq: number, to: number) => msg(seq, { agent: AI, reply: { seq: to, author: '', text: '' } })

describe('who may answer the AI with a reaction', () => {
  it('the person its message answered — followed back through its answers to reactions; another one — not', () => {
    const talk = [msg(1), aiAnswer(2, 1), aiAnswer(3, 2)]
    expect(askerOf(talk[2], talk)?.id).toBe(ME)
    const room = { agents: [AI] }
    expect(reactionCall(talk[2], { id: ME, name: 'Я' }, talk, room, ME)).toEqual({ agent: AI.id, caller: 'owner' })
    expect(reactionCall(talk[2], ANNA, talk, room, ME)).toBeUndefined()
    // (an older message of the agent's — no answer: only seen)
    expect(reactionCall(talk[1], { id: ME, name: 'Я' }, talk, room, ME)).toBeUndefined()
  })
  it('someone else who called the agent: their reaction calls it — when the agent is open to the others', () => {
    const talk = [msg(1, { author: ANNA }), aiAnswer(2, 1)]
    expect(reactionCall(talk[1], ANNA, talk, { agents: [AI] }, ME)).toBeUndefined()
    expect(reactionCall(talk[1], ANNA, talk, { agents: [{ ...AI, open: true }] }, ME)).toEqual({ agent: AI.id, caller: 'other' })
    expect(reactionCall(talk[1], { id: ME, name: 'Я' }, talk, { agents: [{ ...AI, open: true }] }, ME)).toBeUndefined()
  })
  it('what a change put: the reactions there now and not before (taken back, already there — not); one mark per emoji', () => {
    const before = msg(2, { reactions: { '👍': [ANNA] } })
    const after = msg(2, { reactions: { '👍': [ANNA, { id: ME, name: 'Я' }], '👎': [ANNA], '❤': [] } })
    expect(reactionsPut(before, after)).toEqual([
      { emoji: '👍', by: { id: ME, name: 'Я' } },
      { emoji: '👎', by: ANNA },
    ])
    expect(reactionsPut(undefined, after)).toEqual([])
    expect(reactionKey(after, '👍')).toBe('r:2:👍')
  })
})

const pack = (messages: PackMessage[]) =>
  buildPack({ agentName: 'ИИ', owner: 'Анна', instructions: '', links: [], folder: [], messages, question: messages.length - 1, budget: 50_000, access: 'lazy' })

describe('a reaction as the AI reads it', () => {
  it('the reactions on a message in a line, each with who put it (taken back ones — not)', () => {
    expect(reactionsLine({ reactions: { '👍': [{ id: 'a', name: 'Анна' }, { id: 'b', name: 'Борис' }], '❤': [], '🔥': [{ id: 'b', name: 'Борис' }] } })).toBe('👍 Анна, Борис; 🔥 Борис')
    expect(reactionsLine({})).toBe('')
  })
  it('a reaction put instead of words — the question, an answer to the message before it; its rule told only then', () => {
    const asked = { name: 'ИИ', text: 'Перенести схему в заметку?', reactions: '👍 Анна' }
    const p = pack([{ name: 'Анна', text: 'нарисуй схему' }, asked, { name: 'Анна', text: '', reaction: { emoji: '👍' } }])
    expect(p.prompt).toContain('[реакция «👍» на сообщение перед этим]')
    expect(p.prompt).toContain('реакции: 👍 Анна')
    expect(p.system).toContain('<r id="answer.reaction">')
    expect(pack([{ name: 'Анна', text: 'привет' }]).system).not.toContain('<r id="answer.reaction">')
  })
})
