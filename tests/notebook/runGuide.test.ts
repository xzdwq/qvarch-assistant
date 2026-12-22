import { describe, expect, it } from 'vitest'
import { ALL_BLOCK_SPECS } from '../../src/notebook/blocks/specs'
import { componentCatalog, componentsGuide } from '../../src/notebook/blocks/catalog'
import { ofRun as takesPartInRun, runGuide } from '../../src/notebook/blocks/runGuide'
import { aiGuide } from '../../src/shared/agent/aiPart'

describe('the guide to runnable notes — from the block registry', () => {
  const guide = runGuide()
  const ofRun = ALL_BLOCK_SPECS.filter(takesPartInRun)

  it('every kind of a run has a guide of its own, told in a section by its title', () => {
    for (const s of ofRun) {
      const own = aiGuide(s.ai)
      expect(own, s.kind).toBeTruthy()
      expect(guide, s.kind).toContain(`## ${s.title} (${s.kind})\n${own}`)
    }
  })
  it('every other component is named, so a kind added is known without a word changed by hand', () => {
    const run = new Set<string>(ofRun.map((s) => s.kind))
    const other = guide.slice(guide.indexOf('## Другие компоненты'))
    for (const c of componentCatalog().filter((x) => !run.has(x.kind))) expect(other, c.kind).toContain(`${c.kind} — ${c.title}`)
  })
  it('a component is said once: a guide with an example of its own shows no sample besides', () => {
    expect(componentsGuide('http')).not.toContain('Образец')
    const bare = componentCatalog().find((c) => c.sample && !c.guide)
    if (bare) expect(componentsGuide(bare.kind)).toContain('Образец')
  })
})
