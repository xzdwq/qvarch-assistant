import { describe, expect, it } from 'vitest'
import { aiPulse } from '../../src/shared/agent/aiPulse'

const turn = (room: string, doing = 'думает…') => ({ room, title: `Chat ${room}`, agent: 'Claude', doing })

describe('aiPulse', () => {
  it('nothing going on — no light', () => {
    expect(aiPulse([], [])).toBeUndefined()
  })
  it('one turn says who does what', () => {
    expect(aiPulse([], [turn('a', 'вызывает fs_read…')])).toMatchObject({ state: 'working', text: 'ИИ · Claude · вызывает fs_read…', room: 'a' })
  })
  it('several turns are counted, each in the tooltip', () => {
    const p = aiPulse([], [turn('a'), turn('b')])!
    expect(p.text).toBe('ИИ РАБОТАЕТ · 2')
    expect(p.hint.split('\n')).toHaveLength(3)
  })
  it('the person needed outweighs the work', () => {
    const p = aiPulse([{ room: 'w', title: 'A very long chat title that goes on and on', why: 'разрешить шаг' }], [turn('a')])!
    expect(p.state).toBe('waiting')
    expect(p.room).toBe('w')
    expect(p.text.endsWith('…')).toBe(true)
    expect(p.hint).toContain('разрешить шаг')
  })
})
