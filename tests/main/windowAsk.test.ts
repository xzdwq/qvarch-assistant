import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WindowAsk } from '../../src/main/ipc/windowAsk'

/** A window that may be away, be loaded anew: what reached it. */
function windowed(up = true) {
  const sent: Array<{ id: string; op: string }> = []
  const at = { up }
  const ask = new WindowAsk((id, op) => (at.up && sent.push({ id, op }), at.up), 'окно закрыто')
  return { sent, ask, at }
}
beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('WindowAsk', () => {
  it('answered by its id; no window — refused; no answer in time — failed', async () => {
    const w = windowed()
    const a = w.ask.ask('read', {})
    w.ask.settle(w.sent[0].id, true, 'текст')
    await expect(a).resolves.toBe('текст')
    const late = expect(w.ask.ask('read', {}, 1000)).rejects.toThrow('не ответило')
    await vi.advanceTimersByTimeAsync(1001)
    await late
    w.at.up = false
    await expect(w.ask.ask('read', {})).rejects.toThrow('окно закрыто')
  })
  it('kept for the person: waits for a window, asked again of one loaded anew', async () => {
    const w = windowed(false)
    const a = w.ask.askKept('form', {}, 60_000)
    w.at.up = true
    w.ask.windowReady()
    expect(w.sent).toHaveLength(1)
    w.ask.windowReady()
    expect(w.sent.map((s) => s.id)).toEqual([w.sent[0].id, w.sent[0].id])
    w.ask.settle(w.sent[0].id, true, 7)
    await expect(a).resolves.toBe(7)
    w.ask.windowReady()
    expect(w.sent).toHaveLength(2)
  })
  it('an ordinary ask is not asked again', async () => {
    const w = windowed()
    void w.ask.ask('write', {}).catch(() => undefined)
    w.ask.windowReady()
    expect(w.sent).toHaveLength(1)
  })
  it('nobody waits any more (stopped) — it is not asked again', async () => {
    const w = windowed(false)
    const ac = new AbortController()
    const a = w.ask.askKept('form', {}, 60_000, ac.signal)
    ac.abort()
    await expect(a).rejects.toThrow('остановлен')
    w.at.up = true
    w.ask.windowReady()
    expect(w.sent).toHaveLength(0)
  })
})
