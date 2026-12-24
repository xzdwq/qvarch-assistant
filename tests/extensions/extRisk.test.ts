import { describe, expect, it } from 'vitest'
import { extPutRisk } from '../../src/shared/extensions/extRisk'
import { newExtension } from '../../src/shared/extensions/model'

const base = { ...newExtension('x1', 'site.test'), background: 'ext.onMessage(() => 1)' }

describe('extPutRisk', () => {
  it('page CSS / JS only — write', () => {
    expect(extPutRisk({ css: 'a{}', js: 'qa.send(1)' }, base)).toBe('write')
    expect(extPutRisk({ name: 'n', sites: ['a.test'] })).toBe('write')
  })
  it('a new background — risky', () => {
    expect(extPutRisk({ background: 'ext.traffic.onRequest({}, () => undefined)' })).toBe('risky')
    expect(extPutRisk({ background: 'x' }, base)).toBe('risky')
  })
  it('the same background unchanged — write', () => {
    expect(extPutRisk({ background: base.background, css: 'b{}' }, base)).toBe('write')
  })
  it('an empty background on a new one — write', () => {
    expect(extPutRisk({ background: '  ' })).toBe('write')
  })
  it('strict turned on — risky; kept on — write', () => {
    expect(extPutRisk({ strict: true }, base)).toBe('risky')
    expect(extPutRisk({ strict: true }, { ...base, strict: true })).toBe('write')
  })
  it('sites widened to every site with a background — risky', () => {
    expect(extPutRisk({ sites: ['*'] }, base)).toBe('risky')
    expect(extPutRisk({ sites: ['*'] }, { ...base, background: '' })).toBe('write')
  })
})

describe('extPutRisk: access to the app', () => {
  it('an area opened — risky; the same or fewer — write', () => {
    expect(extPutRisk({ access: ['work'] }, base)).toBe('risky')
    expect(extPutRisk({ access: ['work'] })).toBe('risky')
    expect(extPutRisk({ access: ['work'] }, { ...base, access: ['work', 'ui'] })).toBe('write')
    expect(extPutRisk({ access: [] }, { ...base, access: ['work'] })).toBe('write')
  })
})
