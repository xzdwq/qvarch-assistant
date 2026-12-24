import { describe, expect, it, vi } from 'vitest'
import { serveOps } from '../../src/shared/serveOps'

describe('serveOps', () => {
  it('an ask told twice while it is worked on is done once', async () => {
    let end = (_v: string) => undefined as void
    const form = vi.fn(() => new Promise<string>((ok) => (end = ok)))
    const reply = vi.fn()
    const serve = serveOps({ form }, reply)
    serve('a', 'form', {})
    serve('a', 'form', {})
    end('да')
    await Promise.resolve()
    await Promise.resolve()
    expect(form).toHaveBeenCalledTimes(1)
    expect(reply.mock.calls).toEqual([['a', true, 'да']])
  })
  it('an unknown one, one that failed — said why', async () => {
    const reply = vi.fn()
    const serve = serveOps({ bad: () => Promise.reject(new Error('нет')) }, reply)
    serve('a', 'constructor', {})
    serve('b', 'bad', {})
    await new Promise((r) => setTimeout(r))
    expect(reply.mock.calls).toEqual([
      ['a', false, 'Неизвестная операция constructor'],
      ['b', false, 'нет'],
    ])
  })
})
