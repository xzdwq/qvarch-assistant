import { describe, expect, it } from 'vitest'
import { existingNote, notePathOf, noteToWrite, plannedNote } from '../../src/shared/agent/notePaths'
import { planOf, reportOf } from '../../src/shared/agent/harness/report'
import { harnessGuarded } from '../../src/main/agent/harnessTools'

const FILES = ['docs/Отчёт.md', 'Корень.md', 'a/Дубль.md', 'b/Дубль.md', 'board/Схема.qboard']

describe('a note an agent names', () => {
  it('a path as written — a vault path', () => {
    expect(notePathOf(' /docs\\Отчёт ')).toBe('docs/Отчёт.md')
    expect(notePathOf('board/Схема.qboard')).toBe('board/Схема.qboard')
    expect(notePathOf('x.MD')).toBe('x.MD')
  })

  it('one that must be there: by its path (case as on disk), else the one note of its name', () => {
    expect(existingNote('DOCS/отчёт', FILES)).toEqual({ path: 'docs/Отчёт.md' })
    expect(existingNote('Отчёт.md', FILES)).toEqual({ path: 'docs/Отчёт.md' })
    expect(existingNote('board/Схема.qboard', FILES)).toEqual({ path: 'board/Схема.qboard' })
    expect(existingNote('Корень', FILES)).toEqual({ path: 'Корень.md' })
  })

  it('one that must be there: several of the name, a wrong folder, none — said, not guessed', () => {
    expect(existingNote('Дубль', FILES)).toEqual({ error: expect.stringMatching(/несколько.*a\/Дубль\.md, b\/Дубль\.md/) })
    expect(existingNote('other/Отчёт', FILES)).toEqual({ error: expect.stringMatching(/«other\/Отчёт\.md» нет.*docs\/Отчёт\.md/) })
    expect(existingNote('Нет', FILES)).toEqual({ error: expect.stringMatching(/«Нет\.md» нет/) })
  })

  it('a check\'s note: one there found the same way; one not yet written — as given', () => {
    expect(plannedNote('Отчёт.md', FILES)).toEqual({ path: 'docs/Отчёт.md' })
    expect(plannedNote('docs/Новая', FILES)).toEqual({ path: 'docs/Новая.md' })
    expect(plannedNote('Новая', FILES)).toEqual({ path: 'Новая.md' })
    expect(plannedNote('Дубль', FILES)).toEqual({ error: expect.stringMatching(/несколько/) })
  })

  it('a whole rewrite: never to a note named by its name alone elsewhere; a new one said so', () => {
    expect(noteToWrite('docs/отчёт', FILES)).toEqual({ path: 'docs/Отчёт.md', created: false })
    expect(noteToWrite('Отчёт', FILES)).toEqual({ error: expect.stringMatching(/в корне нет, так названы: docs\/Отчёт\.md/) })
    expect(noteToWrite('other/Отчёт', FILES)).toEqual({ path: 'other/Отчёт.md', created: true })
    expect(noteToWrite('Новая', FILES)).toEqual({ path: 'Новая.md', created: true })
  })
})

describe('the harness\'s checks run in the note meant', () => {
  const rules = { noteOf: (p: string) => plannedNote(p, FILES) }
  it('a check named by a note\'s name alone — that note (its folder kept)', () => {
    expect(planOf({ steps: ['a'], criteria: [{ text: 'b', path: 'Отчёт.md', block: 'users' }] }, rules)).toMatchObject({ criteria: [{ check: { path: 'docs/Отчёт.md', block: 'users' } }] })
    expect(reportOf({ state: 'check', note: '', checks: [{ criterion: 1, path: 'Отчёт', block: 'users' }] }, rules)).toMatchObject({ checks: [{ path: 'docs/Отчёт.md' }] })
  })
  it('an ambiguous name — the plan (the report) refused with the notes so named', () => {
    expect(planOf({ steps: ['a'], criteria: [{ text: 'b', path: 'Дубль', block: 'x' }] }, rules)).toMatch(/Критерий «b»: .*a\/Дубль\.md, b\/Дубль\.md/)
    expect(reportOf({ state: 'check', note: '', checks: [{ criterion: 2, path: 'Дубль', block: 'x' }] }, rules)).toMatch(/критерий 2: .*несколько/)
  })
  it('a run by a short name of a check\'s note — still the harness\'s', async () => {
    const tools = harnessGuarded([{ name: 'note_run', description: '', access: 'run', inputSchema: {}, run: async () => 'ok' }], [{ path: 'docs/Отчёт.md', block: 'users' }], (p) => {
      const r = existingNote(p, FILES)
      return 'path' in r ? r.path : notePathOf(p)
    })
    await expect(tools[0].run({ path: 'Отчёт', block: 'users' })).rejects.toThrow(/запускает harness/)
    await expect(tools[0].run({ path: 'docs/Отчёт.md', block: 'other' })).resolves.toBe('ok')
  })
})
