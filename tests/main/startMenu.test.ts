import { beforeEach, describe, expect, it, vi } from 'vitest'

/** The Start menu's shortcuts with the app's id: each has the app's icon, Electron's own one too. */
const EXE = 'C:\\apps\\Q 2 portable.exe'
const links = new Map<string, Record<string, unknown>>()
const nameOf = (p: string) => /([^\\/]+)\.lnk$/.exec(p)![1]
const written: string[] = []
vi.mock('node:fs', async (real) => ({ ...(await real<object>()), existsSync: (p: string) => links.has(nameOf(p)) }))
vi.mock('electron', () => ({
  app: { isPackaged: true, getPath: () => 'C:\\roaming' },
  shell: {
    readShortcutLink: (p: string) => {
      const l = links.get(nameOf(p))!
      if (l.broken) throw new Error('broken')
      return l
    },
    writeShortcutLink: (p: string, how: string, l: Record<string, unknown>) => {
      written.push(`${how} ${nameOf(p)}`)
      links.set(nameOf(p), { ...l })
      return true
    },
  },
}))
const { APP_ID, fixShortcuts } = await import('../../src/main/app/startMenu')

describe.runIf(process.platform === 'win32')('fixShortcuts', () => {
  beforeEach(() => {
    links.clear()
    written.length = 0
    process.env.PORTABLE_EXECUTABLE_FILE = EXE
    return () => void delete process.env.PORTABLE_EXECUTABLE_FILE
  })
  it('Electron’s one, made with its own icon, gets ours — and what Electron looks at to leave it alone', () => {
    links.set('Electron', { target: process.execPath, icon: '', appUserModelId: APP_ID, toastActivatorClsid: '{B6}' })
    fixShortcuts()
    expect(links.get('Electron')).toMatchObject({ target: process.execPath, cwd: expect.stringMatching(/./), icon: EXE, appUserModelId: APP_ID, toastActivatorClsid: expect.stringMatching(/^\{[0-9A-F-]{36}\}$/) })
  })
  it('none yet: Electron’s is made before it does, the person’s own is not', () => {
    fixShortcuts()
    expect(written).toEqual(['create Electron'])
    fixShortcuts()
    expect(written).toHaveLength(1)
  })
  it('the person’s points at a version that was: at this one now', () => {
    links.set('Qvarch Assistant', { target: 'C:\\apps\\Q 1 portable.exe', appUserModelId: APP_ID })
    fixShortcuts()
    expect(links.get('Qvarch Assistant')).toMatchObject({ target: EXE, icon: EXE })
  })
  it('another app’s, or one that cannot be read, stays', () => {
    links.set('Electron', { target: 'C:\\other.exe', appUserModelId: 'other.app' })
    links.set('Qvarch Assistant', { broken: true })
    fixShortcuts()
    expect(written).toEqual([])
  })
})
