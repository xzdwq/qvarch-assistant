import { describe, expect, it } from 'vitest'
import { OUTSIDE_RULES, TOOL_ACCESS, type Rule } from '../../src/shared/agent/spec/rules'
import { tag } from '../../src/shared/agent/spec/text'
import { generalRules, holds, mcpOutsideInstructions, rulesFor, rulesText, type SpecState } from '../../src/shared/agent/spec/compile'
import { TOOL_AREAS } from '../../src/shared/agent/toolPolicy'
import { TURN_MODES } from '../../src/shared/agent/harness/model'
import { moduleRules } from '../../src/main/mcpTools'

/** The areas' rules (from the tool modules) and every rule there is. */
const AREA_RULES = moduleRules()
const RULES = generalRules()
const EVERY: readonly Rule[] = [...RULES, ...AREA_RULES]

/** Every state a turn may be in (the surfaces, the modes, with a document or not, each area alone and none, a chat's turn or a harness's of each mode). */
function* states(): Generator<SpecState> {
  for (const surface of ['doc', 'app'] as const)
    for (const access of TOOL_ACCESS)
      for (const doc of [false, true])
        for (const areas of [[], ...TOOL_AREAS.map((a) => [a])])
          for (const harness of [undefined, ...TURN_MODES])
            for (const workRules of harness ? [false, true] : [false])
              yield { surface, access, areas, doc, places: true, projectRules: true, guides: true, chatDocs: true, ...(doc ? { memory: access === 'none' ? 'read' : 'write' } : {}), ...(harness ? { harness, workRules } : {}) }
}

describe('the agent’s rules: one registry', () => {
  it('each rule once: its id, its text', () => {
    const ids = EVERY.map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
    const texts = EVERY.map((r) => r.text)
    expect(new Set(texts).size).toBe(texts.length)
  })
  it('a rule is an order in a line, short', () => {
    for (const r of EVERY) {
      expect(r.text, r.id).not.toContain('\n')
      expect(r.text.length, r.id).toBeLessThanOrEqual(420)
    }
  })
  it('a rule that names a tool holds only where there are tools', () => {
    const all: readonly Rule[] = RULES
    for (const r of all) if (/\b[a-z]+_[a-z_]+\b/.test(r.text) && !r.when.area) expect(r.when.access?.includes('none') ?? true, r.id).toBe(false)
  })
  it('a rule that names a part of the context holds only where that part is given', () => {
    const PARTS: Record<string, (s: SpecState) => boolean> = {
      '<memory>': (s) => !!s.memory,
      '<document>': (s) => s.doc,
      '<places>': (s) => s.places,
      '<project-rules>': (s) => s.projectRules,
      // (a harness turn's catalog is its own, given in the plan unless the person chose the instructions)
      '<guides>': (s) => s.surface === 'app' && s.guides && !s.harness,
      '<run>': (s) => !!s.harness,
      '<task>': (s) => !!s.harness,
      '<work-rules>': (s) => !!s.workRules,
      // (the area's data comes with its rules: the pack, tools_load, the outside MCP — the `components` part)
      '<components>': (s) => s.areas.includes('notebook'),
      '<chat-docs>': (s) => s.chatDocs,
      '<app-context>': (s) => s.surface === 'app',
      '<link-formats>': (s) => s.access !== 'none',
    }
    for (const s of states())
      for (const r of rulesFor(s, AREA_RULES))
        for (const [part, given] of Object.entries(PARTS)) if (r.text.includes(part)) expect(given(s), `${r.id} in ${JSON.stringify(s)}`).toBe(true)
  })
  it('the way to load tools — only to a model that loads them', () => {
    for (const s of states()) expect(rulesFor(s, AREA_RULES).some((r) => r.text.includes('tools_load'))).toBe(s.access === 'lazy')
  })
  it('a condition left out holds always; each one given must fit', () => {
    const s: SpecState = { surface: 'doc', access: 'all', areas: ['browser'], doc: false, places: false, projectRules: false, guides: false, chatDocs: false }
    expect(holds({}, s)).toBe(true)
    expect(holds({ area: ['work', 'browser'] }, s)).toBe(true)
    expect(holds({ area: ['work'] }, s)).toBe(false)
    expect(holds({ surface: 'app' }, s)).toBe(false)
    expect(holds({ access: ['lazy'] }, s)).toBe(false)
    expect(holds({ harness: false }, s)).toBe(true)
    expect(holds({ harness: ['plan'] }, s)).toBe(false)
    expect(holds({ harness: false }, { ...s, harness: 'plan' })).toBe(false)
    expect(holds({ harness: ['plan'] }, { ...s, harness: 'plan' })).toBe(true)
    expect(holds({ harness: ['plan'] }, { ...s, harness: 'review' })).toBe(false)
  })
  it('a harness turn: the protocol of its mode only; a chat’s turn — none of it', () => {
    const at = (harness?: (typeof TURN_MODES)[number]) => rulesFor({ surface: 'doc', access: 'all', areas: [], doc: true, places: false, projectRules: false, guides: false, chatDocs: false, ...(harness ? { harness } : {}) }).map((r) => r.id)
    expect(at().some((id) => id.startsWith('hr.'))).toBe(false)
    expect(at('plan')).toContain('hr.plan')
    expect(at('plan')).not.toContain('hr.report')
    expect(at('work')).toContain('hr.report')
    expect(at('work')).not.toContain('hr.verdict')
    expect(at('review')).toContain('hr.verdict')
    expect(at('review')).not.toContain('hr.self')
  })
})

describe('the agent’s context: parts in tags', () => {
  it('the rules: the general ones first, each area’s under its name', () => {
    const t = rulesText(rulesFor({ surface: 'doc', access: 'all', areas: ['browser', 'work'], doc: false, places: false, projectRules: false, guides: false, chatDocs: false }, AREA_RULES))
    expect(t).toMatch(/^<rules>\n<r id="answer\./)
    expect(t).toMatch(/<area name="browser">\n(<r [^\n]*\n)*<r id="web\.login">/)
    expect(t).toMatch(/<area name="work">\n(<r [^\n]*\n)*<r id="work\.take">/)
    expect(t.indexOf('<r id="tools.links">')).toBeLessThan(t.indexOf('<area '))
  })
  it('a part with its attributes; an empty one — nothing', () => {
    expect(tag('memory', 'x', { by: 'Анна "А"', none: undefined })).toBe('<memory by="Анна &quot;А&quot;">\nx\n</memory>')
    expect(tag('memory', '  ')).toBe('')
  })
  it('a client from outside the app: the rules of its tools’ areas and of links, nothing of a turn', () => {
    const t = mcpOutsideInstructions(['browser'], { rules: AREA_RULES })
    for (const id of OUTSIDE_RULES) expect(t).toContain(`<r id="${id}">`)
    expect(t).toContain('<r id="web.source">')
    expect(t).toContain('<link-formats>')
    expect(t).not.toContain('<question>')
    expect(t).not.toContain('<r id="answer.question">')
  })
})
