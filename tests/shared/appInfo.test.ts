import { describe, expect, it } from 'vitest'
import { appInfoRows, appInfoText, type AppInfo } from '../../src/shared/appInfo'

const INFO: AppInfo = { app: '1.2.3', build: 'portable', chromium: '150.0.1', electron: '44.0.0', node: '24.1.0', v8: '15.0', system: 'Windows 11 Pro (10.0.1)', arch: 'x64', memory: 31.7 * 1024 ** 3, userAgent: 'UA', exe: 'C:\\a.exe', data: 'C:\\data' }

describe('«Свойства»', () => {
  it('says the app, what it is built of, the system and its files', () => {
    const by = Object.fromEntries(appInfoRows(INFO).map((r) => [r.label, r.value]))
    expect(by).toMatchObject({ 'Qvarch Assistant': '1.2.3 (portable)', Chromium: '150.0.1', Electron: '44.0.0', Система: 'Windows 11 Pro (10.0.1), x64', Память: '32 ГБ' })
    expect(Object.values(by).every(Boolean)).toBe(true)
  })
  it('is copied a line each', () => {
    const rows = appInfoRows(INFO)
    expect(appInfoText(rows).split('\n')).toHaveLength(rows.length)
    expect(appInfoText(rows)).toContain('Chromium: 150.0.1\n')
  })
})
