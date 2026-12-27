import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { QaApi } from '../../src/shared/api'
import * as engine from '../../src/notebook/engine'
import { setRunApi } from '../../src/notebook/engine/runApi'
import { setNoteSource } from '../../src/notebook/engine/noteSource'
import { linkTarget, valuesMd, valuesObject, valuesOf, valuesRefusal, withValues } from '../../src/notebook/blocks/values/model'

describe('«Значения заметки»: its settings', () => {
  it('the note by a link or a path; run: all by default', () => {
    expect(valuesOf('from: [[ESB data]]')).toEqual({ from: 'ESB data', run: 'all' })
    expect(valuesOf('from: [[test/ESB data#Токен|ESB]]\nrun: last')).toEqual({ from: 'test/ESB data', run: 'last' })
    expect(valuesOf('from: test/ESB data.md\nrun: nonsense')).toEqual({ from: 'test/ESB data.md', run: 'all' })
    expect(valuesOf('')).toEqual({ from: '', run: 'all' })
    expect(linkTarget('  [[A|b]] ')).toBe('A')
  })
  it('written back: the note as a link, the default left out', () => {
    expect(withValues('from: ', 'from', 'test/ESB data')).toBe('from: [[test/ESB data]]')
    expect(withValues('from: [[A]]', 'run', 'last')).toBe('from: [[A]]\nrun: last')
    expect(withValues('from: [[A]]\nrun: last', 'run', 'all')).toBe('from: [[A]]')
    expect(valuesMd('src', 'ESB data')).toBe('```values name=src\nfrom: [[ESB data]]\n```')
  })
  it('refused: its own note; a note already asking for this one (a cycle)', () => {
    expect(valuesRefusal('a.md', 'a.md')).toMatch(/своей же заметки/)
    expect(valuesRefusal('a.md', 'b.md', ['a.md'])).toBe('Цикл: a.md → b.md → a.md — заметки берут значения друг у друга')
    expect(valuesRefusal('c.md', 'b.md', ['a.md'])).toBeUndefined()
  })
  it("the note's values as one object (what started its run left out)", () => {
    expect(valuesObject({ trigger: { value: { by: 'hand' } }, esb: { value: { a: 1 } }, n: { value: 2 } })).toEqual({ esb: { a: 1 }, n: 2 })
  })
})

/** Notes on «disk» for the engine (the window's source of notes). */
const texts = new Map<string, string>()
const fence = (info: string, ...body: string[]) => ['```' + info, ...body, '```'].join('\n')

describe('«Значения заметки»: a run', () => {
  const httpRun = vi.fn(async (req: Parameters<QaApi['httpRun']>[0]) => ({ response: { status: 200, statusText: 'OK', headers: [['Content-Type', 'application/json']] as Array<[string, string]>, body: '{"access_token":"T"}', time: 1, size: 20, url: req.url }, hasResult: false, logs: [], vars: {}, chain: [] }))
  beforeAll(() => {
    setRunApi({ runLoad: async () => undefined, runSave: async () => undefined, httpLoad: async () => ({ items: [], vars: [] }), httpRun, httpAbort: async () => undefined, onHttpFeed: () => () => undefined } as unknown as Parameters<typeof setRunApi>[0])
    setNoteSource({ files: () => [...texts.keys()], text: async (p) => texts.get(p) ?? '', loadRuns: async () => undefined })
  })
  it('runs the linked note (its text untouched) and gives its values under the block’s name', async () => {
    texts.set('ctx/ESB.md', [fence('json name=esb', '{"api":"https://x.test"}'), fence('http name=token', 'POST {{ esb.api }}/token')].join('\n'))
    const task = [fence('values name=src', 'from: [[ESB]]'), fence('md template name=msg', 'Bearer {{ src.token.body.access_token }} at {{ src.esb.api }}')].join('\n')
    texts.set('task.md', task)
    await engine.runAll('task.md', task)
    const n = engine.noteRun('task.md')
    expect(n.all).toBeUndefined()
    expect(n.ctx.msg.value).toBe('Bearer T at https://x.test')
    expect(Object.keys(n.ctx.src.value as object)).toEqual(['esb', 'token'])
    expect(httpRun).toHaveBeenCalledTimes(1)
    // (the linked note ran as its own: its values are its, told who asked)
    expect((engine.noteRun('ctx/ESB.md').ctx.trigger.value as { via: string[] }).via).toEqual(['task.md'])
  })
  it('run: last — its last results, the note not run again', async () => {
    httpRun.mockClear()
    const task = fence('values name=src', 'from: [[ESB]]', 'run: last')
    await engine.runAll('task2.md', task)
    expect(httpRun).not.toHaveBeenCalled()
    expect(engine.noteRun('task2.md').ctx.src.value).toMatchObject({ esb: { api: 'https://x.test' } })
  })
  it('a note that is not there, its own note, a cycle — the block fails and says why', async () => {
    await engine.runAll('t3.md', fence('values name=src', 'from: [[nope]]'))
    expect(engine.noteRun('t3.md').all?.error).toMatch(/Заметки «nope» нет/)
    texts.set('a.md', fence('values name=fromB', 'from: [[b]]'))
    texts.set('b.md', fence('values name=fromA', 'from: [[a]]'))
    await engine.runAll('a.md', texts.get('a.md')!)
    expect(engine.noteRun('b.md').all?.error).toMatch(/Цикл: a\.md → b\.md → a\.md/)
    expect(engine.noteRun('a.md').all?.error).toMatch(/Заметка «b» выполнилась с ошибкой: .*Цикл/)
  })
  it('the linked note failing — the block fails with its error', async () => {
    texts.set('bad.md', fence('md template name=x', '{{ none }}'))
    await engine.runAll('t4.md', fence('values name=src', 'from: [[bad]]'))
    expect(engine.noteRun('t4.md').all?.error).toMatch(/Заметка «bad» выполнилась с ошибкой: .*Нет значения/)
  })
})
