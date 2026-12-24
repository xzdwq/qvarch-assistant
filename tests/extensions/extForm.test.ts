import { describe, expect, it } from 'vitest'
import { clockOf, formErrors, formSpec, formValues } from '../../src/shared/extensions/extForm'
import { FormQueue } from '../../src/shared/extensions/formQueue'

const NOW = new Date(2026, 0, 15, 14, 33).getTime()
const spec = (fields: unknown[], over = {}) => formSpec({ id: 'f', title: 'Взять в работу', fields, ...over }, NOW)

describe('formSpec: the extension’s word checked', () => {
  it('its defaults', () => {
    const s = spec([{ id: 'n', type: 'text', label: 'Имя' }])
    expect(s).toMatchObject({ id: 'f', title: 'Взять в работу', ok: 'ОК', text: '' })
    expect(formSpec({ title: 'Удалить?' }, NOW)).toMatchObject({ id: '', fields: [] })
  })
  it('every kind of field starts with a value of its own', () => {
    const f = (type: string, value?: unknown, more = {}) => ({ id: type, type, label: type, value, ...more })
    const s = spec([f('text', 5), f('textarea'), f('number', '7'), f('duration', 90), f('date'), f('time'), f('select', undefined, { options: ['a', { value: 'b', label: 'Б' }] }), f('checkbox', 1), f('task', 'KEY-1'), f('kind'), f('folder', 'Проекты')])
    expect(formValues(s)).toEqual({ text: '5', textarea: '', number: 7, duration: 90, date: '2026-01-15', time: '14:30', select: 'a', checkbox: true, task: { key: 'KEY-1', summary: '' }, kind: 'task', folder: 'Проекты' })
  })
  it('refused: no title, an unknown kind, an id twice, too many fields, a select with nothing to pick', () => {
    expect(() => formSpec({}, NOW)).toThrow('title')
    expect(() => spec([{ id: 'a', type: 'constructor' }])).toThrow('type')
    expect(() => spec([{ id: 'a', type: 'text' }, { id: 'a', type: 'text' }])).toThrow('дважды')
    expect(() => spec(Array.from({ length: 31 }, (_, i) => ({ id: `f${i}`, type: 'text' })))).toThrow('30')
    expect(() => spec([{ id: 'a', type: 'select' }])).toThrow('options')
  })
  it('a wrong value given is not kept', () => {
    expect(formValues(spec([{ id: 'd', type: 'date', value: 'завтра' }, { id: 't', type: 'time', value: '99:00' }, { id: 'n', type: 'number', value: 'x' }]))).toEqual({ d: '2026-01-15', t: '14:30', n: null })
  })
})

describe('formErrors', () => {
  it('what is needed and empty; a duration too short', () => {
    const s = spec([{ id: 'a', type: 'text', required: true }, { id: 't', type: 'task', required: true }, { id: 'd', type: 'duration' }, { id: 'b', type: 'text' }])
    expect(Object.keys(formErrors(s, { a: ' ', t: null, d: 4, b: '' }))).toEqual(['a', 't', 'd'])
    expect(formErrors(s, { a: 'x', t: { key: 'K-1', summary: '' }, d: 5, b: '' })).toEqual({})
  })
})

describe('a time as typed', () => {
  it('the usual ways; anything else is no time', () => {
    expect(['9', '9:30', '9.30', '930', '0930', ' 23:59 ', '9-05'].map(clockOf)).toEqual(['09:00', '09:30', '09:30', '09:30', '09:30', '23:59', '09:05'])
    expect(['', '24:00', '9:75', '9:3', 'утро', '12345'].map(clockOf)).toEqual(Array(6).fill(undefined))
  })
  it('a form with a time not understood is not accepted', () => {
    const s = spec([{ id: 't', type: 'time' }, { id: 'n', type: 'number' }])
    expect(Object.keys(formErrors(s, { t: '9:3', n: NaN }))).toEqual(['t', 'n'])
    expect(formErrors(s, { t: '09:30', n: 0 })).toEqual({})
  })
})

describe('FormQueue', () => {
  it('one after another; the answer goes to its own', async () => {
    const q = new FormQueue()
    const a = q.add('x1', 'Моё', spec([], { id: 'a' }))
    const b = q.add('x1', 'Моё', spec([], { id: 'b' }))
    expect(q.current()?.spec.id).toBe('a')
    q.answer({ ok: 1 })
    expect(q.current()?.spec.id).toBe('b')
    q.answer(null)
    expect(await Promise.all([a, b])).toEqual([{ ok: 1 }, null])
    expect(q.current()).toBeUndefined()
  })
  it('the same id while it is open or waits — no second one; another extension’s is its own; closed — shown again', async () => {
    const q = new FormQueue()
    void q.add('x1', 'Моё', spec([]))
    expect(await q.add('x1', 'Моё', spec([]))).toBeNull()
    void q.add('x2', 'Другое', spec([]))
    expect(q.size).toBe(2)
    q.answer(null)
    q.answer(null)
    void q.add('x1', 'Моё', spec([]))
    expect(q.current()?.spec.id).toBe('f')
  })
  it('no id — every call is a form of its own', () => {
    const q = new FormQueue()
    void q.add('x1', 'Моё', spec([], { id: undefined }))
    void q.add('x1', 'Моё', spec([], { id: undefined }))
    expect(q.size).toBe(2)
  })
  it('one form nobody waits for any more goes alone', async () => {
    const q = new FormQueue()
    const a = q.add('x1', 'Моё', spec([], { id: 'a' }), 'ask1')
    void q.add('x1', 'Моё', spec([], { id: 'b' }), 'ask2')
    q.drop('x1', 'ask1')
    expect(await a).toBeNull()
    expect(q.current()?.spec.id).toBe('b')
  })
  it('an extension stopped: its forms go, the others stay', async () => {
    const q = new FormQueue()
    const mine = [q.add('x1', 'Моё', spec([], { id: 'a' })), q.add('x1', 'Моё', spec([], { id: 'b' }))]
    void q.add('x2', 'Другое', spec([]))
    q.drop('x1')
    expect(await Promise.all(mine)).toEqual([null, null])
    expect(q.current()?.extId).toBe('x2')
  })
})
