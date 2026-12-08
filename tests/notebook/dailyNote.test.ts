import { describe, expect, it } from 'vitest'
import { dailyNotePath, dailyNoteText, dayTitle, isDayKey } from '../../src/notebook/domain/dailyNote'
import { parseWork } from '../../src/notebook/blocks/work/model'
import { propMap } from '../../src/shared/notebook/noteProps'

describe('a day’s note', () => {
  it('its path and title', () => {
    expect(dailyNotePath('2026-12-08')).toBe('Дни/08.12.2026.md')
    expect(dayTitle('2026-12-08')).toBe('Вторник, 8 декабря 2026')
    expect(isDayKey('2026-12-08')).toBe(true)
    expect(isDayKey('2026-13-40')).toBe(false)
    expect(isDayKey('08.12.2026')).toBe(false)
  })
  it('its date as a property, the day’s work as a block for that day', () => {
    const text = dailyNoteText('2026-12-08')
    expect(propMap(text)).toEqual({ date: '2026-12-08', tags: ['день'] })
    const fence = /```work\n[\s\S]*?```/.exec(text)![0]
    expect(parseWork(fence)).toMatchObject({ period: 'custom', from: '2026-12-08', to: '2026-12-08', view: 'list' })
  })
})
