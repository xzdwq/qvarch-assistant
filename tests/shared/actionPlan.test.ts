import { describe, expect, it } from 'vitest'
import { missingParam, paramFor, textParam, type ActionSaid, type AppAction } from '../../src/shared/actions/action'
import { checkPlan, doneText, planLine, planRisk, readPlan, runPlan, thenDo, withoutWords, waysTo, withValue } from '../../src/shared/actions/plan'

const a = (id: string, more: Partial<ActionSaid> = {}): AppAction => ({ id, home: 'section:x', title: id, words: [id], about: id, icon: 'x', risk: 'write', ai: true, ...more })
const open = a('b.open', { title: 'Открыть адрес', line: 'Открыть {url}', takes: { url: { title: 'адрес', type: 'url' } }, gives: 'tab', bridge: true })
const watch = a('c.watch', { title: 'Следить за ошибками', takes: { tab: { title: 'вкладка', type: 'tab', optional: true } }, gives: 'tab' })
const theme = a('l.scheme', { title: 'Тема', takes: { value: { title: 'тема', type: 'choice', options: [{ id: 'dark', title: 'Тёмная' }, { id: 'light', title: 'Светлая' }] } } })
const corners = a('l.radius', { title: 'Скругление', takes: { value: { title: 'px', type: 'number', min: 0, max: 14 } } })
const note = a('n.new', { title: 'Новая заметка', takes: { name: { title: 'название', type: 'text', optional: true } }, gives: 'note' })
const wipe = a('n.wipe', { title: 'Стереть', takes: { tab: { title: 'вкладка', type: 'tab' } }, risk: 'risky', gives: 'note', bridge: true })
const own = a('x.own', { ai: { none: 'личное' } })
const ALL = [open, watch, theme, corners, note, wipe, own]
const get = (id: string) => ALL.find((x) => x.id === id)
const url = { type: 'url', value: 'https://example.com' }

describe('a chain put together', () => {
  it('a value goes straight in, or through the steps that only open what is needed', () => {
    expect(waysTo(url, open, ALL)).toEqual([[{ do: 'b.open', with: { url: url.value } }]])
    const [plan] = waysTo(url, watch, ALL)
    expect(plan).toEqual([{ do: 'b.open', with: { url: url.value } }, { do: 'c.watch', with: { tab: { from: 0 } } }])
    expect(planLine(plan, get)).toBe('Открыть example.com → Следить за ошибками')
  })
  it('several as short — all of them; a risky one is never put in; too far — none', () => {
    const other = a('b.view', { takes: { u: { title: 'a', type: 'url' } }, gives: 'tab', bridge: true })
    expect(waysTo(url, watch, [...ALL, other])).toHaveLength(2)
    const read = a('r', { takes: { note: { title: 'n', type: 'note' } } })
    expect(waysTo(url, read, ALL)).toEqual([])
    expect(waysTo({ type: 'emoji', value: '😀' }, watch, ALL)).toEqual([])
    // (a step put in that needs more than it is given)
    const asks = a('q', { takes: { u: { title: 'a', type: 'url' }, n: { title: 'b', type: 'number' } }, gives: 'note', bridge: true })
    expect(waysTo(url, read, [asks])).toEqual([])
  })
  it('gone on by what takes the last step’s value', () => {
    const plan = [{ do: 'b.open', with: { url: url.value } }]
    expect(thenDo(plan, watch, get)).toHaveLength(2)
    expect(thenDo(plan, note, get)).toBeUndefined()
    expect(thenDo([], watch, get)).toBeUndefined()
    expect(withValue([{ do: 'n.new', with: {} }], 'name', 'План')).toEqual([{ do: 'n.new', with: { name: 'План' } }])
  })
  it('done with its words, it is ready for others: the same is not made twice', () => {
    const named = [{ do: 'n.new', with: { name: 'План' } }]
    expect(withoutWords(named, get)).toEqual([{ do: 'n.new', with: {} }])
    // (nothing typed in it — the very same plan, to be done again)
    const dark = [{ do: 'l.scheme', with: { value: 'dark' } }]
    expect(withoutWords(dark, get)).toBe(dark)
    // the words of a step before the last: what goes on from it has nothing to go on from
    expect(withoutWords([...named, { do: 'l.scheme', with: { value: 'dark' } }], get)).toBeUndefined()
  })
  it('where a value goes, what is missing, where the words go', () => {
    expect(paramFor(open, 'url')).toBe('url')
    expect(missingParam(open, {})).toBe('url')
    expect(missingParam(watch, {})).toBeUndefined()
    expect(textParam(note)).toBe('name')
    expect(textParam(note, { name: 'x' })).toBeUndefined()
  })
})

describe('a plan from outside is checked before anything is done', () => {
  const bad = (raw: unknown, by: 'ai' | 'person' = 'ai') => () => checkPlan(readPlan(raw), get, by)
  it('its shape', () => {
    expect(bad('нет')).toThrow('список шагов')
    expect(bad([])).toThrow('список шагов')
    expect(bad([{}])).toThrow('Шаг 1')
    expect(bad([{ do: 'n.new', with: [] }])).toThrow('with')
    expect(bad(Array.from({ length: 50 }, () => ({ do: 'n.new' })))).toThrow('не больше 10')
    expect(readPlan('[{"do":"action:n.new","with":{"name":null}}]')).toEqual([{ do: 'n.new', with: {} }])
  })
  it('its actions and values, each named', () => {
    expect(bad([{ do: 'z' }])).toThrow('«z»')
    expect(bad([{ do: 'n.new', with: { constructor: 'x' } }])).toThrow('constructor')
    expect(bad([{ do: 'n.new', with: { nam: 'x' } }])).toThrow(/nam.*name\?/)
    expect(bad([{ do: 'b.open' }])).toThrow('не хватает «url»')
    expect(bad([{ do: 'b.open', with: { url: 'a b' } }])).toThrow('адрес')
    expect(bad([{ do: 'l.scheme', with: { value: 'pink' } }])).toThrow('dark (Тёмная)')
    expect(bad([{ do: 'l.radius', with: { value: 90 } }])).toThrow('от 0 до 14')
    expect(checkPlan(readPlan([{ do: 'l.radius', with: { value: '4' } }, { do: 'b.open', with: { url: 'example.com' } }]), get)).toEqual([{ do: 'l.radius', with: { value: 4 } }, { do: 'b.open', with: { url: 'https://example.com' } }])
  })
  it('what a step takes from another: one before it, of the type', () => {
    expect(bad([{ do: 'c.watch', with: { tab: { from: 0 } } }])).toThrow('from')
    expect(bad([{ do: 'n.new' }, { do: 'c.watch', with: { tab: { from: 0 } } }])).toThrow('даёт «заметка»')
    expect(bad([{ do: 'l.scheme', with: { value: 'dark' } }, { do: 'c.watch', with: { tab: { from: 0 } } }])).toThrow('ничего')
    expect(bad([{ do: 'b.open', with: { url: 'example.com' } }, { do: 'c.watch', with: { tab: { from: 0 } } }])).not.toThrow()
  })
  it('the person’s own is not the AI’s; the risk — the greatest of the steps', () => {
    expect(bad([{ do: 'x.own' }])).toThrow('личное')
    expect(bad([{ do: 'x.own' }], 'person')).not.toThrow()
    expect(planRisk([{ do: 'n.new', with: {} }, { do: 'n.wipe', with: {} }], get)).toBe('risky')
    expect(planRisk([], get)).toBe('read')
  })
})

describe('a plan done', () => {
  const plan = checkPlan([{ do: 'b.open', with: { url: 'example.com' } }, { do: 'c.watch', with: { tab: { from: 0 } } }], get)
  it('step by step, each given what the one before gave', async () => {
    const got: unknown[] = []
    const r = await runPlan(plan, (id, v) => (got.push([id, v]), { said: id, value: `${id}!` }))
    expect(got).toEqual([['b.open', { url: 'https://example.com' }], ['c.watch', { tab: 'b.open!' }]])
    expect(r).toEqual({ done: ['b.open', 'c.watch'], value: 'c.watch!' })
    expect(doneText(r, plan, get)).toBe('b.open; c.watch')
  })
  it('a step that fails stops it: what is done is told, and where it stopped', async () => {
    const r = await runPlan(plan, (id) => {
      if (id === 'c.watch') throw new Error('нет связи')
      return { said: 'Открыто', value: 't' }
    })
    expect(doneText(r, plan, get)).toBe('Сделано: Открыто. Не вышло «Следить за ошибками»: нет связи')
    expect((await runPlan(plan, () => ({ said: 'x' }))).failed).toMatchObject({ step: 1 })
  })
  it('stopped by the person — the rest is not done', async () => {
    const ac = new AbortController()
    const r = await runPlan(plan, () => (ac.abort(), { said: 'Открыто', value: 't' }), { signal: ac.signal })
    expect(doneText(r, plan, get)).toBe('Сделано: Открыто. Остановлено перед «Следить за ошибками»')
  })
  it('its line: a variant by its name, a title alone with no values', () => {
    expect(planLine([{ do: 'l.scheme', with: { value: 'dark' } }], get)).toBe('Тема: Тёмная')
    expect(planLine([{ do: 'n.new', with: {} }], get)).toBe('Новая заметка')
  })
})
