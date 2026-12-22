import { describe, expect, it } from 'vitest'
import { WITH_TOOLS, type Rule } from '../../src/shared/agent/spec/rules'
import { generalRules } from '../../src/shared/agent/spec/compile'
import { moduleRules } from '../../src/main/mcpTools'
import { rulesOfDoc, toolDoc } from '../../src/shared/agent/spec/toolDoc'
import { placeTools } from '../../src/main/agent/placeTools'
import { everyTool, SOME_PLACE } from './everyTool'

const tools = everyTool() as { name: string; description: string; areas?: readonly string[] }[]
/** Every rule: the general ones and the areas' (of the tool modules). */
const EVERY: readonly Rule[] = [...generalRules(), ...moduleRules()]
const byId = new Map<string, Rule>(EVERY.map((r) => [r.id, r]))

/** The fields of `when` a tool's being at hand already answers: the rule is given wherever the tool is. */
const HELD_BY_TOOL = new Set(['access', 'area'])
/** The folders' tools are given only when the chat has folders. */
const PLACE_TOOLS = new Set(placeTools([SOME_PLACE]).map((t) => t.name))
const heldWith = (r: Rule, areas: readonly string[], name: string) =>
  Object.keys(r.when).every((k) => HELD_BY_TOOL.has(k) || (k === 'places' && PLACE_TOOLS.has(name))) &&
  (!r.when.access || WITH_TOOLS.every((m) => r.when.access!.includes(m))) &&
  (!r.when.area || r.when.area.some((a) => areas.includes(a)))

/** A description's sentences long enough to be a said thing (short ones — «пусто — все» — repeat by nature). */
const sentences = (s: string) =>
  s
    .split(/(?<=[.!?])\s+/)
    .map((x) => x.trim())
    .filter((x) => x.length >= 60)

describe('toolDoc', () => {
  it('says the parts in one order, each marked; the rules are read back', () => {
    const d = toolDoc({ does: 'Сделать дело', when: 'нужно', not: 'другого', returns: 'итог', rules: ['tools.links', 'answer.facts'] })
    expect(d).toBe('Сделать дело. Когда: нужно. Не для: другого. Ответ: итог. Правила: tools.links, answer.facts.')
    expect(rulesOfDoc(d)).toEqual(['tools.links', 'answer.facts'])
    expect(rulesOfDoc(toolDoc({ does: 'Просто.' }))).toEqual([])
  })
})

describe('the tools’ descriptions', () => {
  it('every tool is described in the one shape: an action said first, the marks in their order', () => {
    const order = ['Когда:', 'Не для:', 'Ответ:', 'Правила:']
    for (const t of tools) {
      expect(t.description, t.name).toMatch(/^[^\s]/)
      const at = order.map((m) => t.description.indexOf(m)).filter((i) => i >= 0)
      expect(at, t.name).toEqual([...at].sort((a, b) => a - b))
    }
  })
  it('a rule a tool points to exists and is given wherever the tool is', () => {
    expect(tools.filter((t) => rulesOfDoc(t.description).length).length).toBeGreaterThan(5)
    for (const t of tools)
      for (const id of rulesOfDoc(t.description)) {
        const r = byId.get(id)
        expect(r, `${t.name} → ${id}`).toBeTruthy()
        expect(heldWith(r!, t.areas ?? ['notebook'], t.name), `${t.name} → ${id}`).toBe(true)
      }
  })
  it('nothing is said twice: no long sentence in two tools, nor in a tool and a rule', () => {
    const seen = new Map<string, string>()
    for (const r of EVERY) for (const s of sentences(r.text)) seen.set(s, `rule ${r.id}`)
    for (const t of tools)
      for (const s of sentences(t.description)) {
        expect(seen.get(s), `${t.name}: «${s}»`).toBeUndefined()
        seen.set(s, t.name)
      }
  })
})
