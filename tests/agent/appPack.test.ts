import { describe, expect, it } from 'vitest'
import { moduleAreaTitles, qvarchTools, type ToolCtx } from '../../src/main/mcpTools'
import { appAreaData } from '../../src/main/tools/areaData'
import { buildPack, type PackInput } from '../../src/shared/agent/contextPack'
import { turnScope } from '../../src/shared/agent/turn'
import { ruleAreas } from '../../src/shared/agent/spec/compile'

const input = (over: Partial<PackInput> = {}): PackInput => ({
  agentName: 'ИИ',
  owner: 'Владелец',
  instructions: '',
  links: [],
  folder: [],
  messages: [{ name: 'Владелец', text: 'открой сайт' }],
  question: 0,
  budget: 50_000,
  access: 'lazy',
  // (the areas, as the app gives them: from the tool modules)
  areaData: appAreaData(qvarchTools({} as ToolCtx)),
  ...over,
})

describe('a panel chat’s other documents in the pack', () => {
  it('lists its other notes and its folders with their notes; the rule to read them comes with them', () => {
    const p = buildPack(input({ chatDocs: { docs: ['P/Отчёт'], folders: [{ path: 'P/Тесты', notes: ['P/Тесты/Вход'] }] } }))
    expect(p.prompt).toContain('<chat-docs>\nЕщё документы чата: P/Отчёт\nПапка чата «P/Тесты»: P/Тесты/Вход\n</chat-docs>')
    expect(p.system).toContain('<r id="chat.docs">')
    const none = buildPack(input())
    expect(none.prompt).not.toContain('<chat-docs>')
    expect(none.system).not.toContain('chat.docs')
  })
})

describe('agent: the app chat pack', () => {
  it('an app chat: the assistant of the app, every section with what it offers, where the person is — last', () => {
    const p = buildPack(input({ surface: 'app', app: '<app-context>Пользователь сейчас в разделе «Браузер».</app-context>' }))
    expect(p.system).toMatch(/^<role>\nТы — «ИИ», ассистент приложения Qvarch/)
    expect(p.system).toContain(`<sections>\n- Моя работа (work): ${moduleAreaTitles().work}; инструменты: `)
    expect(p.system).toContain('- Настройки (settings): Оформление — app_do; Интерфейс — app_do; Браузер — app_do; только у человека: Основное, ')
    expect(p.system.trimEnd().endsWith('</app-context>')).toBe(true)
  })
  it('an app chat lists the how-tos, and the rule to read one before the work', () => {
    const p = buildPack(input({ surface: 'app', guides: '- fill-day — Заполнить занятость за день: плашки' }))
    expect(p.system).toContain('<guides>\n- fill-day — Заполнить занятость за день')
    expect(p.system).toContain('harness_guides_read')
  })
  it('a document chat: its role, no sections, no app context', () => {
    const p = buildPack(input())
    expect(p.system).toMatch(/^<role>\nТы — «ИИ», ИИ-помощник; владелец — Владелец\. Участвуешь в обсуждении документа/)
    expect(p.system).not.toContain('<sections>')
    expect(p.system).not.toContain('<app-context>')
  })
})

describe('agent: the rules by how the model has the tools', () => {
  it('loaded by it: the way to load them; all at once: no word of loading; none: no tool named at all', () => {
    const lazy = buildPack(input({ access: 'lazy' })).system
    const all = buildPack(input({ access: 'all' })).system
    const none = buildPack(input({ access: 'none', surface: 'app', guides: '- g — G: x', places: ['C:\\p'] })).system
    expect(lazy).toContain('tools_load')
    expect(all).not.toContain('tools_load')
    expect(all).toContain('<r id="tools.listed">')
    expect(none).toContain('<r id="tools.none">')
    expect(none).not.toContain('<link-formats>')
    // (a tool's name is a word with «_»: none in the rules of a turn without tools)
    const rules = none.slice(none.indexOf('<rules>'), none.indexOf('</rules>'))
    expect(rules).not.toMatch(/\b[a-z]+_[a-z_]+\b/)
  })
  it('the areas whose rules a turn starts with', () => {
    expect(ruleAreas('all', { doc: false, section: 'browser', given: ['core', 'work', 'browser', 'work'] })).toEqual(['core', 'work', 'browser'])
    expect(ruleAreas('lazy', { doc: true, section: 'browser', given: ['core', 'work'] })).toEqual(['browser', 'notebook'])
    expect(ruleAreas('lazy', { doc: false, given: ['browser'] })).toEqual([])
    expect(ruleAreas('none', { doc: true, section: 'browser', given: ['browser'] })).toEqual([])
  })
  it('an area at hand brings its rules, the others not', () => {
    const browser = buildPack(input({ areas: ['browser'] })).system
    expect(browser).toContain('<r id="web.source">')
    expect(browser).not.toContain('<r id="work.lanes">')
    const notebook = buildPack(input({ areas: ['notebook'] })).system
    expect(notebook).toContain('note_components')
    expect(notebook).toContain('<r id="web.locators">')
    expect(notebook).not.toContain('<r id="web.source">')
  })
  it('folders of the computer: the read-only tools and the way to run commands', () => {
    const p = buildPack(input({ access: 'all', places: ['C:\\p'] })).system
    expect(p).toContain('<places>\n- C:\\p\n</places>')
    expect(p).toContain('<r id="places.commands">')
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
