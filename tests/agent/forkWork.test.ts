import { describe, expect, it, vi } from 'vitest'
import { FORKS_PER_TURN, forkReportText, forkTaskText } from '../../src/shared/agent/forkWork'
import { chatTools } from '../../src/main/agent/chatTools'
import type { TurnRequest } from '../../src/shared/agent/turn'

const req = (o: Partial<TurnRequest> = {}) => ({ room: 'r1', agent: 'a1', caller: 'owner', ...o }) as TurnRequest

describe('fork work texts', () => {
  it('the task says where it came from', () => {
    expect(forkTaskText('  check the page  ', 'Main')).toBe('Задание из чата «Main» (работай здесь, итог вернётся туда):\ncheck the page')
  })
  it('the report links the fork and tells how it went', () => {
    expect(forkReportText({ id: 'abcd', title: 'Fork' }, { text: 'done' })).toBe('Форк [Fork](qvarch://chat/abcd) готов:\ndone')
    expect(forkReportText({ id: 'abcd', title: 'Fork' }, { text: '', error: 'boom' })).toContain('не справился:\nboom')
    expect(forkReportText({ id: 'abcd', title: 'Fork' }, { text: '', stopped: true })).toMatch(/остановлен\.$/)
  })
  it('a long answer is cut', () => {
    const r = forkReportText({ id: 'abcd', title: 'F' }, { text: 'x'.repeat(2000) })
    expect(r.length).toBeLessThan(700)
    expect(r.endsWith('…')).toBe(true)
  })
})

describe('chat tools', () => {
  it('a fork sends no forks of its own', () => {
    const names = chatTools(req({ forked: true }), vi.fn()).map((t) => t.name)
    expect(names).toEqual(['chat_rename'])
  })
  it('a turn sends a few forks at most', async () => {
    const ui = vi.fn(async () => ({ id: 'f1', title: 'Fork' })) as never
    const fork = chatTools(req(), ui).find((t) => t.name === 'chat_fork')!
    for (let i = 0; i < FORKS_PER_TURN; i++) expect(await fork.run({ task: 'x' })).toContain('qvarch://chat/f1')
    await expect(fork.run({ task: 'x' })).rejects.toThrow()
    await expect(chatTools(req(), ui)[0].run({ task: ' ' })).rejects.toThrow()
  })
  it('both are the owner’s only', () => {
    expect(chatTools(req(), vi.fn()).every((t) => t.access === 'run')).toBe(true)
  })
})
