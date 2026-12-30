import { beforeEach, describe, expect, it, vi } from 'vitest'

const heard = new Map<string, (...a: unknown[]) => unknown>()
vi.mock('../../src/main/ipc/router', () => ({
  handle: (name: string, fn: (...a: unknown[]) => unknown) => heard.set(name, fn),
  listen: (name: string, fn: (...a: unknown[]) => unknown) => heard.set(name, fn),
}))
vi.mock('../../src/main/app/windowKeys', () => ({ pressOf: (k: unknown) => k }))
vi.mock('../../src/main/app/appContext', () => ({ contentsOf: (w?: { wc: unknown }) => w?.wc }))
import { registerSearchIpc } from '../../src/main/ipc/searchIpc'

const page = () => ({ focus: vi.fn(), isDestroyed: () => false })
const KEY = { code: 'KeyF', ctrl: false, alt: true, shift: false, meta: false }

describe('the search line’s key', () => {
  let rule: (wc: unknown, key: unknown) => (() => void) | undefined
  const main = page()
  const told = vi.fn()
  beforeEach(() => {
    vi.clearAllMocks()
    const app = { store: { cfg: { ui: { search: { hotkey: 'Alt+KeyF' } } } }, windows: { main: { wc: main } }, emitToMain: told }
    registerSearchIpc(app as never, { add: (r: typeof rule) => (rule = r) } as never)
  })
  const press = (wc: unknown) => rule(wc, KEY)?.()
  const left = (back: boolean) => heard.get('searchLeft')!({}, back)

  it('pressed in a page: the window takes the focus; left — the page has it back', () => {
    const site = page()
    press(site)
    expect(main.focus).toHaveBeenCalledOnce()
    expect(told).toHaveBeenCalledWith('onSearchKey')
    left(true)
    expect(site.focus).toHaveBeenCalledOnce()
  })
  it('pressed again in the open line: the way back is kept', () => {
    const site = page()
    press(site)
    press(main)
    left(true)
    expect(site.focus).toHaveBeenCalledOnce()
  })
  it('something picked: the page is forgotten — the next time has its own', () => {
    const site = page()
    press(site)
    left(false)
    press(main)
    left(true)
    expect(site.focus).not.toHaveBeenCalled()
  })
  it('another key is not its', () => expect(rule(main, { ...KEY, shift: true })).toBeUndefined())
})
