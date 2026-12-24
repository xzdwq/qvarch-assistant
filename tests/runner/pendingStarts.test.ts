import { describe, expect, it } from 'vitest'
import { PendingStarts } from '../../src/main/runner/pendingStarts'

describe('a run being made ready (no process yet)', () => {
  it('stopped meanwhile — it must not start; the next run of the same block is not touched by that stop', () => {
    const s = new PendingStarts()
    const first = s.begin('a')
    s.stop('a', 'Остановлено')
    expect(first.reason).toBe('Остановлено')
    s.end('a', first)
    const second = s.begin('a')
    expect(second.reason).toBeUndefined()
  })
  it('a stop with nothing being made ready is not kept for later', () => {
    const s = new PendingStarts()
    s.stop('a', 'Остановлено')
    expect(s.begin('a').reason).toBeUndefined()
  })
  it('run again before it started: the old one gives way, its end does not take away the new one’s mark', () => {
    const s = new PendingStarts()
    const old = s.begin('a')
    const next = s.begin('a')
    expect(old.reason).toBe('Перезапущено')
    s.end('a', old)
    s.stop('a', 'Остановлено')
    expect(next.reason).toBe('Остановлено')
    expect(old.reason).toBe('Перезапущено')
  })
  it('the app closing: every one of them', () => {
    const s = new PendingStarts()
    const both = [s.begin('a'), s.begin('b')]
    s.stopAll('Закрывается')
    expect(both.map((x) => x.reason)).toEqual(['Закрывается', 'Закрывается'])
  })
})
