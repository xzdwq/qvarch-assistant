import { describe, expect, it } from 'vitest'
import { canAiEdit, parseDayKey, parseDayTime } from '../../src/shared/tracker/aiBlocks'

describe('parseDayTime', () => {
  it('a day and HH:MM — local time', () => {
    expect(parseDayTime('2026-12-19', '09:30')).toBe(new Date(2026, 11, 19, 9, 30).getTime())
    expect(parseDayTime('2026-12-19', '9:05')).toBe(new Date(2026, 11, 19, 9, 5).getTime())
  })
  it('24:00 — the end of the day', () => {
    expect(parseDayTime('2026-12-19', '24:00')).toBe(new Date(2026, 11, 20).getTime())
  })
  it('a wrong time or day — an error', () => {
    expect(() => parseDayTime('2026-12-19', '25:00')).toThrow('HH:MM')
    expect(() => parseDayTime('2026-12-19', '10:60')).toThrow('HH:MM')
    expect(() => parseDayTime('2026-12-19', 'утро')).toThrow('HH:MM')
    expect(() => parseDayTime('19.12.2026', '10:00')).toThrow('YYYY-MM-DD')
    expect(() => parseDayTime('2026-02-30', '10:00')).toThrow('YYYY-MM-DD')
  })
})

describe('parseDayKey', () => {
  it('a real YYYY-MM-DD day — itself, trimmed', () => {
    expect(parseDayKey(' 2026-12-19 ')).toBe('2026-12-19')
    expect(parseDayKey('2028-02-29')).toBe('2028-02-29')
  })
  it('words, other formats and impossible dates — an error', () => {
    for (const bad of ['tomorrow', 'today', '2026-12-1', '19.12.2026', '2026-02-29', '2026-13-01', '2026-00-10', ''])
      expect(() => parseDayKey(bad)).toThrow('YYYY-MM-DD')
  })
})

describe('canAiEdit', () => {
  it('only an AI draft the person has not touched', () => {
    expect(canAiEdit({ source: 'ai', aiDraft: true })).toBe(true)
    expect(canAiEdit({ source: 'ai' })).toBe(false)
    expect(canAiEdit({ source: 'manual', aiDraft: true })).toBe(false)
    expect(canAiEdit({ source: 'outlook' })).toBe(false)
  })
})
