import { describe, expect, it } from 'vitest'
import { CHECK_REPORT_MAX, checkReport } from '../../src/shared/browser/checkReport'
import { DEFAULT_CHECK, type CheckProblem } from '../../src/shared/check'

const problem = (id: string, sev: CheckProblem['sev'], kind: CheckProblem['kind'], extra: Partial<CheckProblem> = {}): CheckProblem => ({ id, kind, sev, title: `t-${id}`, page: 'https://site/p', tabId: 't1', at: 1, last: 1, count: 1, key: id, ...extra })
const on = { settings: { ...DEFAULT_CHECK, on: true }, blocked: [] }

describe('«Проверка» for an agent', () => {
  it('off and empty: says how to start', () => {
    const r = checkReport({ settings: DEFAULT_CHECK, blocked: [] }, [])
    expect(r).toContain('выключена')
    expect(r).toContain('Находок нет')
  })
  it('the most severe first, a line each with its count and request', () => {
    const r = checkReport(on, [problem('a', 'low', 'slow'), problem('b', 'high', 'http5xx', { count: 3, req: { method: 'POST', url: 'u', status: 500 } })])
    const lines = r.split('\n').filter((l) => l.startsWith('- '))
    expect(lines[0]).toBe('- [high] Ошибка сервера (5xx): t-b ×3 · POST 500 · https://site/p')
    expect(lines[1]).toContain('[low]')
  })
  it('a long list in parts', () => {
    const many = Array.from({ length: CHECK_REPORT_MAX + 5 }, (_, i) => problem(String(i), 'mid', 'console'))
    expect(checkReport(on, many)).toContain(`offset=${CHECK_REPORT_MAX}`)
    expect(checkReport(on, many, CHECK_REPORT_MAX).split('\n').filter((l) => l.startsWith('- '))).toHaveLength(5)
  })
})
