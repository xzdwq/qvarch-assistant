import { describe, expect, it } from 'vitest'
import { activeFields, formErrors, formResult, formSpec, formValues, shownValue } from '../../src/shared/extensions/extForm'

/** Fields that depend on others (`when`): shown or pressable only by the value of a field above. */
const spec = (fields: unknown[]) => formSpec({ title: 'Карточка', fields }, 0)
const STATUS = { id: 'status', type: 'select', options: ['', 'dev', 'test'].map((value) => ({ value: value || 'none', label: value })) }

describe('when', () => {
  const s = spec([
    STATUS,
    { id: 'work', type: 'checkbox', value: true, when: { status: 'dev' }, whenNot: 'disable' },
    { id: 'minutes', type: 'duration', required: true, when: { work: true } },
    { id: 'fact', type: 'number', required: true, when: { status: ['test', 'done'] } },
  ])
  const now = (over: object) => ({ ...formValues(s), ...over })

  it('a field counts while what it waits for is so — down the chain', () => {
    expect([...activeFields(s, now({}))]).toEqual(['status'])
    expect([...activeFields(s, now({ status: 'dev' }))]).toEqual(['status', 'work', 'minutes'])
    expect([...activeFields(s, now({ status: 'dev', work: false }))]).toEqual(['status', 'work'])
    expect([...activeFields(s, now({ status: 'test' }))]).toEqual(['status', 'fact'])
  })
  it('one that does not count keeps nothing back and is null in the answer', () => {
    expect(formErrors(s, now({}))).toEqual({})
    expect(Object.keys(formErrors(s, now({ status: 'test' })))).toEqual(['fact'])
    expect(formResult(s, now({ status: 'on', fact: 5, minutes: 30 }))).toEqual({ status: 'on', work: null, minutes: null, fact: null })
    expect(formResult(s, now({ status: 'test', fact: 0 }))).toEqual({ status: 'test', work: null, minutes: null, fact: 0 })
  })
  it('a checkbox that does not count looks unticked; its tick comes back', () => {
    const work = s.fields[1]
    expect([shownValue(work, true, false), shownValue(work, true, true)]).toEqual([false, true])
    expect(shownValue(s.fields[3], 5, false)).toBe(5)
  })
  it('a number, a tick, a task are compared by what they say', () => {
    const t = spec([{ id: 'n', type: 'number', value: 3 }, { id: 't', type: 'task', value: 'KEY-1' }, { id: 'a', type: 'text', when: { n: 3, t: 'KEY-1' } }])
    expect(activeFields(t, formValues(t)).has('a')).toBe(true)
    expect(activeFields(t, { ...formValues(t), t: null }).has('a')).toBe(false)
  })
  it('hidden unless told to be greyed', () => {
    expect(s.fields.map((f) => f.whenNot)).toEqual(['hide', 'disable', 'hide', 'hide'])
  })
  it('refused: a field below or itself, one that is not there, nothing to compare with', () => {
    expect(() => spec([{ id: 'a', type: 'text', when: { b: 1 } }, { id: 'b', type: 'text' }])).toThrow('выше')
    expect(() => spec([{ id: 'a', type: 'text', when: { a: 1 } }])).toThrow('выше')
    expect(() => spec([STATUS, { id: 'a', type: 'text', when: { status: [] } }])).toThrow('when')
    expect(() => spec([STATUS, { id: 'a', type: 'text', when: 'status' }])).toThrow('when')
  })
})
