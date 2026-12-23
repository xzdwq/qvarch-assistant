import { describe, expect, it } from 'vitest'
import { activeToolNames, filterForScope, inArea, riskOf, type ToolMeta } from '../../src/shared/agent/toolPolicy'
import { areaContents } from '../../src/shared/agent/spec/areas'
import { featuresLine } from '../../src/shared/agent/featureAi'
import { panelFeatures } from '../../src/renderer/src/app/browser/panels/browserPanels'
import { sectionsSaid } from '../../src/renderer/src/app/sectionModules'

const tools: ToolMeta[] = [
  { name: 'kb_search', areas: ['core'] },
  { name: 'page_click', areas: ['browser'] },
  { name: 'work_block_add', areas: ['work'] },
  { name: 'note_read' },
  { name: 'page_eval', areas: ['browser'], risk: 'risky' },
  { name: 'ext_put', areas: ['browser'], risk: (a) => (a.background ? 'risky' : 'write') },
]

describe('agent tools: the set of a step', () => {
  it('only the ones always at hand until the agent loads more — by name', () => {
    const all: ToolMeta[] = [...tools, { name: 'tools_find', areas: ['core'], atHand: true }, { name: 'link_read', areas: ['core'], atHand: true }]
    expect([...activeToolNames(all, new Set())].sort()).toEqual(['link_read', 'tools_find'])
    expect([...activeToolNames(all, new Set(['page_click', 'nope']))].sort()).toEqual(['link_read', 'page_click', 'tools_find'])
  })
  it("a group of tools put in an area keeps a tool's own areas", () => {
    const g = inArea('work', [{ name: 'a' }, { name: 'b', areas: ['browser'] as const }])
    expect(g.map((t) => t.areas)).toEqual([['work'], ['browser']])
  })
  it('what an area has is its tools there are, by name — nothing listed by hand', () => {
    const titles = { notebook: 'заметки', browser: 'страницы' }
    const got = areaContents([{ name: 'note_read' }, { name: 'page_read', areas: ['browser'] }, { name: 'cron_list', areas: ['notebook'] }], { titles, sections: sectionsSaid() }, { notebook: 'компоненты: sql' })
    expect(got.notebook).toBe(`${titles.notebook}; инструменты: note_read, cron_list; компоненты: sql`)
    expect(got.browser).toBe(`${titles.browser}; инструменты: page_read; панели: ${featuresLine(panelFeatures())}`)
    expect(got.release).toBe('')
  })
})

describe('agent tools: the risk of a call', () => {
  it('by the tool, by its arguments, else by its access', () => {
    expect(riskOf(tools[4], 'run', {})).toBe('risky')
    expect(riskOf(tools[5], 'write', { background: 'x' })).toBe('risky')
    expect(riskOf(tools[5], 'write', {})).toBe('write')
    expect(riskOf(tools[0], 'read', {})).toBe('read')
    expect(riskOf(tools[1], 'run', {})).toBe('write')
  })
  it('a turn that may not ask for risky steps does not get the always-risky tools', () => {
    const names = filterForScope(tools, { risky: false }).map((t) => t.name)
    expect(names).not.toContain('page_eval')
    expect(names).toContain('ext_put')
    expect(filterForScope(tools, { risky: true })).toHaveLength(tools.length)
  })
})
