import { describe, expect, it } from 'vitest'
import { activeToolNames, filterForScope, inArea, riskOf, TOOL_AREAS, AREA_BRIEF, type ToolMeta } from '../../src/shared/agent/toolPolicy'

const tools: ToolMeta[] = [
  { name: 'kb_search', areas: ['core'] },
  { name: 'page_click', areas: ['browser'] },
  { name: 'work_block_add', areas: ['work'] },
  { name: 'note_read' },
  { name: 'page_eval', areas: ['browser'], risk: 'risky' },
  { name: 'ext_put', areas: ['browser'], risk: (a) => (a.background ? 'risky' : 'write') },
]

describe('agent tools: the set of a step', () => {
  it("the core and the section's own; the others not", () => {
    const s = activeToolNames(tools, 'browser', new Set())
    expect([...s].sort()).toEqual(['ext_put', 'kb_search', 'page_click', 'page_eval'])
  })
  it('a section loaded by the agent joins the set', () => {
    expect(activeToolNames(tools, 'browser', new Set(['work'])).has('work_block_add')).toBe(true)
  })
  it('a tool with no areas is a notebook one', () => {
    expect(activeToolNames(tools, 'notebook', new Set()).has('note_read')).toBe(true)
    expect(activeToolNames(tools, 'work', new Set()).has('note_read')).toBe(false)
  })
  it('no section (a client outside the app) — every tool', () => {
    expect(activeToolNames(tools, undefined, new Set()).size).toBe(tools.length)
  })
  it("a group of tools put in an area keeps a tool's own areas", () => {
    const g = inArea('work', [{ name: 'a' }, { name: 'b', areas: ['browser'] as const }])
    expect(g.map((t) => t.areas)).toEqual([['work'], ['browser']])
  })
  it('each area is described for the catalog', () => {
    for (const a of TOOL_AREAS) expect(AREA_BRIEF[a].length).toBeGreaterThan(5)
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
