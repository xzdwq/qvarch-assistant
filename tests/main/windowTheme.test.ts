import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { themeRoot, windowLook } from '../../src/shared/theme'

const el = vi.hoisted(() => ({ theme: undefined as unknown, asked: [] as string[] }))
vi.mock('electron', () => ({
  app: { on: vi.fn() },
  BrowserWindow: class {},
  contextBridge: { exposeInMainWorld: vi.fn() },
  ipcRenderer: { sendSync: (channel: string) => (el.asked.push(channel), el.theme) },
  webUtils: {},
}))

/** A root element as the preload uses it. */
const makeRoot = () => {
  const vars: Record<string, string> = {}
  return { dataset: {} as Record<string, string>, vars, style: { setProperty: (n: string, v: string) => void (vars[n] = v) } }
}
type Root = ReturnType<typeof makeRoot>

describe("a window's theme before its first paint (the preload)", () => {
  const doc: { documentElement: Root | null } = { documentElement: null }
  let rootMade: (() => void) | undefined
  beforeEach(() => {
    vi.resetModules()
    el.asked.length = 0
    el.theme = themeRoot({ scheme: 'light', contrast: 'soft' }, true)
    doc.documentElement = null
    rootMade = undefined
    vi.stubGlobal('document', doc)
    vi.stubGlobal('MutationObserver', class {
      constructor(cb: () => void) {
        rootMade = cb
      }
      observe() {}
      disconnect() {
        rootMade = undefined
      }
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('put on the root at once, asked for in one crossing', async () => {
    const root = (doc.documentElement = makeRoot())
    await import('../../src/preload/index')
    expect(el.asked).toEqual(['qa:themeNow'])
    expect(root.dataset).toMatchObject({ scheme: 'light', contrast: 'soft' })
    expect(root.vars['--accent']).toBe('#ff6b00')
  })
  it('the document without a root yet: put when the root appears', async () => {
    await import('../../src/preload/index')
    const root = (doc.documentElement = makeRoot())
    rootMade?.()
    expect(root.dataset.scheme).toBe('light')
    expect(rootMade).toBeUndefined()
  })
  it('no answer: the window still opens', async () => {
    el.theme = undefined
    const root = (doc.documentElement = makeRoot())
    await import('../../src/preload/index')
    expect(root.dataset).toEqual({})
  })
})

describe('the pages main writes itself', () => {
  it('the sign-in window: the colours of the look it is asked in', async () => {
    const { loginPage } = await import('../../src/main/browser/siteSignIn')
    for (const scheme of ['dark', 'light'] as const) {
      const look = windowLook({ scheme }, true)
      expect(loginPage(look)).toContain(`:root{color-scheme:${scheme}}`)
      expect(loginPage(look)).toContain(`background:${look.bg};color:${look.symbol}`)
    }
  })
  it('the source viewer: dark unless the light is asked for', async () => {
    const { sourcePage } = await import('../../src/main/viewSource')
    const fetcher = async () => new Response('<p>', { headers: { 'content-type': 'text/html' } })
    const dark = await (await sourcePage('https://site.test/', fetcher)).text()
    const light = await (await sourcePage('https://site.test/', fetcher, 'light')).text()
    expect(dark).toContain('color-scheme:dark;\n    --src-bg:#0d1117')
    expect(light).toContain('color-scheme:light;\n    --src-bg:#ffffff')
    // the same variables in both
    const names = (page: string) => page.match(/--src-[\w-]+(?=:)/g)
    expect(names(light)).toEqual(names(dark))
  })
})
