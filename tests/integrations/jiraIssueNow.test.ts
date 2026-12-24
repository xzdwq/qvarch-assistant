import { describe, expect, it } from 'vitest'
import { fieldIds, lastStatusChange, pickField } from '../../src/main/jira/issueNow'

const move = (id: string, created: string, from: string, to: string, accountId = 'me') => ({ id, created, author: { accountId }, items: [{ field: 'status', fromString: from, toString: to }] })

describe('lastStatusChange', () => {
  it('the latest move whatever the order, other edits passed over', () => {
    const histories = [move('2', '2026-01-02T10:00:00.000+0300', 'A', 'B'), move('3', '2026-01-03T10:00:00.000+0300', 'B', 'C'), { id: '4', created: '2026-01-04T10:00:00.000+0300', items: [{ field: 'summary', toString: 'x' }] }]
    expect(lastStatusChange({ histories }, 'me')).toEqual({ id: '3', from: 'B', to: 'C', at: Date.parse('2026-01-03T10:00:00.000+0300'), mine: true })
    expect(lastStatusChange({ histories: [...histories].reverse() }, 'other')).toMatchObject({ id: '3', mine: false })
  })
  it('nothing to tell of', () => {
    expect(lastStatusChange(undefined, 'me')).toBeUndefined()
    expect(lastStatusChange({ histories: [{ id: '1' }] }, 'me')).toBeUndefined()
  })
})

describe('a field by its name or id', () => {
  const fields = [{ id: 'customfield_1', name: 'Длительность' }, { id: 'customfield_2', name: 'Длительность' }, { id: 'timeoriginalestimate', name: 'Original estimate' }]
  it('by id, by name in any case', () => {
    expect(fieldIds(fields, 'timeoriginalestimate')).toEqual(['timeoriginalestimate'])
    expect(fieldIds(fields, ' original ESTIMATE ')).toEqual(['timeoriginalestimate'])
    expect(fieldIds(fields, 'длительность')).toEqual(['customfield_1', 'customfield_2'])
  })
  it('none such — said with the ones alike', () => {
    expect(() => fieldIds(fields, 'Длит')).toThrow('Длительность')
    expect(() => fieldIds(fields, 'zzz')).toThrow('Нет поля')
  })
  it('of the ones of one name — the only one filled; several filled — said', () => {
    const ids = ['customfield_1', 'customfield_2']
    expect(pickField(ids, { customfield_1: null, customfield_2: 3 })).toBe(3)
    expect(pickField(ids, { customfield_1: null })).toBeNull()
    expect(pickField(ids, { customfield_1: 0, customfield_2: [] })).toBe(0)
    expect(() => pickField(ids, { customfield_1: 1, customfield_2: 2 })).toThrow('customfield_1, customfield_2')
  })
})
