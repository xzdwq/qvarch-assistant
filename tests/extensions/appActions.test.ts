import { describe, expect, it, vi } from 'vitest'
import { AppActions, BackgroundGone } from '../../src/main/extensions/appActions'
import type { AppHost, CallFrom } from '../../src/main/extensions/appHost'
import { newExtension } from '../../src/shared/extensions/model'

const ext = (access: string[], on = true) => ({ ...newExtension('x1', 'site.test'), name: 'Моё', on, access })
const forever = () => new Promise<never>(() => undefined)

describe('AppActions', () => {
  it('done with the arguments given, for the extension that asks', async () => {
    const add = vi.fn((_h: AppHost, from: CallFrom, a: unknown) => ({ from: from.name, a }))
    await expect(new AppActions({} as AppHost, { work: { add } }).call(ext(['work']), 'work', 'add', [1])).resolves.toEqual({ from: 'Моё', a: 1 })
  })
  it('no access, no such method, turned off — refused', async () => {
    const a = new AppActions({} as AppHost, { work: { add: () => 1 } })
    await expect(a.call(ext([]), 'work', 'add', [])).rejects.toThrow('нет доступа к work: добавь в access')
    await expect(a.call(ext(['work']), 'work', 'constructor', [])).rejects.toThrow('Нет действия')
    await expect(a.call(ext(['work', 'constructor']), 'constructor', 'name', [])).rejects.toThrow('Нет действия')
    await expect(a.call(ext(['work'], false), 'work', 'add', [])).rejects.toThrow('выключено')
  })
  it('20 calls wait at most; the ended ones make room', async () => {
    let end = () => undefined as void
    const a = new AppActions({} as AppHost, { ui: { form: forever, one: () => new Promise<void>((ok) => (end = ok)) } })
    const x = ext(['ui'])
    const one = a.call(x, 'ui', 'one', [])
    for (let i = 0; i < 19; i++) void a.call(x, 'ui', 'form', []).catch(() => undefined)
    await expect(a.call(x, 'ui', 'form', [])).rejects.toThrow('Слишком много')
    end()
    await one
    const more = a.call(x, 'ui', 'form', [])
    a.stopped('x1')
    await expect(more).rejects.toBeInstanceOf(BackgroundGone)
  })
  it('its background stopped: what waits is told and dropped; another extension’s goes on', async () => {
    const signals: AbortSignal[] = []
    const a = new AppActions({} as AppHost, { ui: { form: (_h: AppHost, f: CallFrom) => (signals.push(f.signal), forever()) } })
    const mine = a.call(ext(['ui']), 'ui', 'form', [])
    void a.call({ ...ext(['ui']), id: 'x2' }, 'ui', 'form', []).catch(() => undefined)
    a.stopped('x1')
    await expect(mine).rejects.toBeInstanceOf(BackgroundGone)
    expect(signals.map((s) => s.aborted)).toEqual([true, false])
  })
})
