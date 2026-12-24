import { describe, expect, it } from 'vitest'
import { workBlock } from '../../src/shared/extensions/workBlock'

const at = (h: number, m: number, d = 15) => new Date(2026, 0, d, h, m).getTime()
const NOW = at(14, 33)
const make = (raw: unknown, now = NOW) => workBlock(raw, now, (id) => ['task', 'call'].includes(id), (key) => (key === 'KEY-1' ? 'Из списка' : undefined))

describe('workBlock: a block of time an extension adds', () => {
  it('from now (down to 5 minutes), a task’s, the person’s own', () => {
    const { day, entry } = make({ task: { key: 'KEY-2', summary: 'Форма' }, minutes: 90 })
    expect(day).toBe('2026-01-15')
    expect(entry).toEqual({ start: at(14, 30), end: at(16, 0), kind: 'task', label: 'Форма', source: 'manual', task: { key: 'KEY-2', summary: 'Форма' } })
  })
  it('a task by its key alone: its title from the app, else the key', () => {
    expect(make({ task: 'key-1', minutes: 30 }).entry).toMatchObject({ label: 'Из списка', task: { key: 'KEY-1', summary: 'Из списка' } })
    expect(make({ task: 'KEY-9', minutes: 30 }).entry).toMatchObject({ label: 'KEY-9', task: { key: 'KEY-9', summary: 'KEY-9' } })
  })
  it('no task — a label is needed; a form’s empty task is none', () => {
    expect(make({ task: null, label: ' Разбор ', minutes: 30, kind: 'call', description: 'д' }).entry).toMatchObject({ label: 'Разбор', kind: 'call', description: 'д' })
    expect(make({ label: 'x', minutes: 30 }).entry).not.toHaveProperty('task')
    expect(() => make({ minutes: 30 })).toThrow('task или label')
  })
  it('another day and time; the end at midnight exactly is still that day', () => {
    expect(make({ label: 'x', minutes: 30, day: '2026-01-16', start: '23:30' })).toMatchObject({ day: '2026-01-16', entry: { start: at(23, 30, 16), end: at(0, 0, 17) } })
    expect(() => make({ label: 'x', minutes: 60, start: '23:30' })).toThrow('до конца дня')
    expect(() => make({ label: 'x', minutes: 60 }, at(23, 40))).toThrow('до конца дня')
  })
  it('wrong minutes, day, kind — refused', () => {
    for (const minutes of [4, NaN, 'час', undefined, null]) expect(() => make({ label: 'x', minutes })).toThrow('minutes')
    expect(() => make({ label: 'x', minutes: 30, day: 'tomorrow' })).toThrow('YYYY-MM-DD')
    expect(() => make({ label: 'x', minutes: 30, kind: 'nope' })).toThrow('вида')
  })
})
