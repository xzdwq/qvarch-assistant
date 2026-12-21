import { describe, expect, it } from 'vitest'
import { traceSummary } from '../../src/shared/agent/docAi'

const line = (tool: string, ok = true) => ({ tool, args: '', ok, result: '' })

describe('trace summary', () => {
  it('counts steps, orders tools by use and counts failures', () => {
    const s = traceSummary([line('read'), line('find'), line('read', false), line('read')])
    expect(s).toEqual({ count: '4 шага', tools: 'read ×3, find', failed: 1 })
  })
  it('words the count by number', () => {
    expect(traceSummary([line('a')]).count).toBe('1 шаг')
    expect(traceSummary(Array.from({ length: 11 }, () => line('a'))).count).toBe('11 шагов')
    expect(traceSummary([]).tools).toBe('')
  })
})
