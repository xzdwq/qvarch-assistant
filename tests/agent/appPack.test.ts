import { describe, expect, it } from 'vitest'
import { buildPack, type PackInput } from '../../src/shared/agent/contextPack'
import { turnScope } from '../../src/shared/agent/turn'

const input = (over: Partial<PackInput> = {}): PackInput => ({
  agentName: 'ИИ',
  owner: 'Владелец',
  instructions: '',
  links: [],
  folder: [],
  messages: [{ name: 'Владелец', text: 'открой сайт' }],
  question: 0,
  budget: 50_000,
  tools: true,
  ...over,
})

describe('agent: the app chat pack', () => {
  it('an app chat: the assistant of the app, where the person is, what each section offers', () => {
    const p = buildPack(input({ surface: 'app', app: '<app-context>Пользователь сейчас в разделе «Браузер».</app-context>', sections: '- Браузер: сайты' }))
    expect(p.system.split('\n')[0]).toContain('ассистент приложения Qvarch')
    expect(p.system).not.toContain('участвуешь в обсуждении в документе')
    expect(p.system).toContain('<app-context>')
    expect(p.system).toContain('- Браузер: сайты')
  })
  it('an app chat lists the instructions to read (harness_guides_read)', () => {
    const p = buildPack(input({ surface: 'app', sections: '- Браузер: сайты', guides: '- fill-day — Заполнить занятость за день: плашки' }))
    expect(p.system).toContain('- fill-day — Заполнить занятость за день')
    expect(p.system).toContain('harness_guides_read')
  })
  it('a document chat stays as it was (no app context)', () => {
    const p = buildPack(input())
    expect(p.system.split('\n')[0]).toContain('участвуешь в обсуждении в документе')
    expect(p.system).not.toContain('<app-context>')
  })
})

describe('agent: what a turn may do by who called it and from where', () => {
  it('the owner in the app chat: everything', () => {
    expect(turnScope('owner', 'app')).toEqual({ app: true, focusNote: true, navigate: true, risky: true })
  })
  it('someone else: nothing of the owner’s app', () => {
    expect(turnScope('other', 'app')).toEqual({ app: false, focusNote: false, navigate: false, risky: false })
    expect(turnScope('other', 'doc')).toEqual({ app: false, focusNote: false, navigate: false, risky: false })
  })
  it('the owner in a document chat: the document is the context; may still go places and ask for risky steps', () => {
    expect(turnScope('owner', 'doc')).toEqual({ app: false, focusNote: false, navigate: true, risky: true })
  })
})
