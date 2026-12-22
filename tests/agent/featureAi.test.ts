import { describe, expect, it } from 'vitest'
import { sectionOf, sectionsSaid } from '../../src/renderer/src/app/sectionModules'
import { allFeatures, featuresLine, featureTools, type FeatureSet } from '../../src/shared/agent/featureAi'
import { COPY_INFO } from '../../src/shared/browser/inspect/constants'
import { areaContents, sectionBrief } from '../../src/shared/agent/spec/areas'
import { areasOf } from '../../src/shared/agent/toolPolicy'
import { everyTool } from './everyTool'

/** Every section's feature sets, with the area their tools must be in (none — any). */
const SETS = sectionsSaid().flatMap(({ id, ai }) =>
  'features' in ai && ai.features ? [{ section: id, set: ai.features as FeatureSet, area: 'area' in ai ? ai.area : undefined }] : [],
)

describe('what the agent knows of the window’s features', () => {
  const tools = new Map(everyTool().map((t) => [t.name, t]))

  it('every feature set is checked (the browser’s panels, «Инструменты»)', () => {
    expect(SETS.map((x) => x.section)).toEqual(expect.arrayContaining(['browser', 'tools']))
    // (the parts too: the inspector's menu and its copies)
    const browser = SETS.find((x) => x.section === 'browser')!
    expect(allFeatures(browser.set)).toEqual(expect.arrayContaining(Object.values(COPY_INFO)))
  })

  it('the tools a feature names exist, in its section’s area', () => {
    let named = 0
    for (const { section, set, area } of SETS)
      for (const name of featureTools(set)) {
        named++
        const tool = tools.get(name)
        expect(tool, `${section}: ${name}`).toBeTruthy()
        if (area) expect(areasOf(tool!), `${section}: ${name}`).toContain(area)
      }
    expect(named).toBeGreaterThan(0)
  })

  it('a feature the agent leaves alone says why', () => {
    for (const { set } of SETS) for (const f of allFeatures(set)) if ('none' in f.ai) expect(f.ai.none.length, f.label).toBeGreaterThan(10)
    for (const { id, ai } of sectionsSaid()) if ('none' in ai) expect(ai.none.length, id).toBeGreaterThan(10)
  })

  it('the line names the tools of a feature and the person’s own ones apart', () => {
    const line = featuresLine({ a: { label: 'Карта', ai: { tools: ['api_map'] } }, b: { label: 'Пароли', ai: { none: 'агенту не показываются' } } })
    expect(line).toBe('Карта — api_map; только у человека: Пароли')
  })

  it('the sections’ briefs carry their features', () => {
    const said = (id: 'tools' | 'browser') => sectionsSaid().find((s) => s.id === id)!
    expect(sectionOf('tools').label.length).toBeGreaterThan(0)
    expect(sectionBrief(said('tools'))).toContain('только у человека')
    const contents = areaContents(everyTool(), { titles: {}, sections: sectionsSaid() })
    expect(sectionBrief(said('browser'), contents)).toContain('панели: Проверка — browser_check')
    expect(sectionBrief(said('browser'), contents)).toContain('только у человека: Запись')
  })
})
