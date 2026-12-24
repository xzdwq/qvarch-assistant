import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { appActionTable } from '../../src/main/extensions/appActions'
import { appAreas, appHelp, appMethods, isAppArea } from '../../src/shared/extensions/appAreas'
import { EXT_API_HELP } from '../../src/shared/extensions/apiHelp'

const filesOf = (dir: string) => readdirSync(join(__dirname, '../../src', dir)).map((f) => f.replace(/\.ts$/, '')).sort()

describe('the app as extensions use it — modules found by the build', () => {
  it('every file is an area that describes itself', () => {
    expect(appAreas.map((a) => a.id).sort()).toEqual(filesOf('shared/extensions/app'))
    for (const a of appAreas) {
      expect(a.about.trim(), a.id).not.toBe('')
      for (const [m, help] of Object.entries(a.methods)) expect(help, `${a.id}.${m}`).toContain(`ext.app.${a.id}.${m}(`)
    }
  })
  it('the methods', () => {
    expect(appMethods()).toEqual({ ui: ['form', 'notify', 'open'], tasks: ['get', 'find', 'field'], work: ['add', 'list'], notes: ['create', 'append', 'read', 'find', 'fromHtml'], ai: ['ask'] })
  })
  it('each described method is done in main, and nothing undescribed is', () => {
    expect(filesOf('main/extensions/app')).toEqual(filesOf('shared/extensions/app'))
    expect(Object.fromEntries(Object.entries(appActionTable()).map(([id, t]) => [id, Object.keys(t).sort()]))).toEqual(Object.fromEntries(Object.entries(appMethods()).map(([id, m]) => [id, [...m].sort()])))
  })
  it('an unknown name is no area', () => {
    expect(isAppArea('work')).toBe(true)
    expect(isAppArea('constructor')).toBe(false)
  })
  it('the AI reads of them, and of no particular site', () => {
    expect(EXT_API_HELP).toContain(appHelp())
    for (const said of ['qa.onOpen', 'qa.each', 'qa.watch', 'qa.button', 'qa.ask', 'ext.onAsk', 'ext.traffic.onDone']) expect(EXT_API_HELP).toContain(said)
    expect(EXT_API_HELP).not.toMatch(/confluence|atlassian/i)
  })
})
