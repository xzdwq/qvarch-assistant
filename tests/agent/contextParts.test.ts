import { describe, expect, it } from 'vitest'
import { CONTEXT_PARTS, contextPartFiles } from '../../src/shared/agent/spec/contextParts'
import { generalRules } from '../../src/shared/agent/spec/compile'
import { moduleRules } from '../../src/main/mcpTools'

/** What the pack says itself around the parts: the role, the rules. */
const PACK_OWN = ['role', 'rules']

describe('the parts of an agent’s context — each a module with its rules', () => {
  it('every file of parts/ is a part (an undescribed one fails here)', () => {
    const files = contextPartFiles()
    expect(files.length).toBeGreaterThan(10)
    for (const [file, part] of files) expect(part, `${file}: no \`part\` exported`).toBeTruthy()
  })

  it('each tag is said by one part', () => {
    const tags = CONTEXT_PARTS.map((p) => p.tag)
    expect(new Set(tags).size).toBe(tags.length)
  })

  it('every <tag> a rule names is said: a part, a tag inside one, or the pack’s own', () => {
    const said = new Set([...PACK_OWN, ...CONTEXT_PARTS.flatMap((p) => [p.tag, ...(p.inner ?? [])])])
    // (`name=<value>` — a placeholder of an argument, not a part)
    const named = [...generalRules(), ...moduleRules()].flatMap((r) => [...r.text.matchAll(/(?<!=)<([a-z][a-z-]*)>/g)].map((m) => ({ id: r.id, tag: m[1] })))
    expect(named.length).toBeGreaterThan(5)
    for (const n of named) expect(said, `${n.id}: <${n.tag}>`).toContain(n.tag)
  })

  it('a part’s rules are about it: a part gone takes its rules along (none is left in the turn’s own protocol)', () => {
    const ids = generalRules().map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ['doc.truth', 'places.read', 'hr.loop', 'links.format']) expect(CONTEXT_PARTS.some((p) => p.rules?.some((r) => r.id === id)), id).toBe(true)
  })
})
