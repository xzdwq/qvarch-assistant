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
  it('a panel chat’s document is given by its agent; a chat in a note has its note — no such tool', async () => {
    expect(chatTools(req({ surface: 'doc' }), vi.fn()).map((t) => t.name)).not.toContain('chat_doc')
    const ui = vi.fn(async (_op: string, a: Record<string, unknown>) => (a.action === 'clear' ? { docs: [], folders: [] } : { docs: ['Проект/Тест сайта.md'], folders: ['Проект'] })) as never
    const doc = chatTools(req({ surface: 'app' }), ui).find((t) => t.name === 'chat_doc')!
    expect(doc.access).toBe('run')
    const said = await doc.run({ path: 'Тест сайта' })
    expect(said).toContain('[[Проект/Тест сайта]]')
    expect(said).toContain('папка «Проект»')
    expect(ui).toHaveBeenCalledWith('chatDoc', { room: 'r1', path: 'Тест сайта', action: 'add' })
    expect(await doc.run({ path: '' })).toContain('action: clear')
    expect(await doc.run({ action: 'clear' })).toBe('У чата больше нет документов')
  })
  it('a note bound while the chat has no document becomes the turn’s document at once; one it has stays', async () => {
    const ui = vi.fn(async () => ({ docs: ['Проект/Тест сайта.md'], folders: [] })) as never
    const turnDoc: { path?: string } = {}
    const said = await chatTools(req({ surface: 'app' }), ui, turnDoc).find((t) => t.name === 'chat_doc')!.run({ path: 'Тест сайта' })
    expect(turnDoc.path).toBe('Проект/Тест сайта.md')
    expect(said).toContain('doc_memory')
    const kept = { path: 'Другое.md' }
    await chatTools(req({ surface: 'app' }), ui, kept).find((t) => t.name === 'chat_doc')!.run({ path: 'Тест сайта' })
    expect(kept.path).toBe('Другое.md')
  })
})
