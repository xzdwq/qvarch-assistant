import { describe, expect, it } from 'vitest'
import { clipText, RESULT_MAX } from '../../src/shared/agent/clip'

describe('agent: a long result cut, the rest asked for by offset', () => {
  it('a short text as it is', () => {
    expect(clipText('коротко')).toBe('коротко')
  })
  it('a long one: its start and where the rest begins', () => {
    const text = 'a'.repeat(RESULT_MAX + 500)
    const out = clipText(text)
    expect(out.startsWith('a'.repeat(1000))).toBe(true)
    expect(out).toContain(`показано 0–${RESULT_MAX} из ${RESULT_MAX + 500} символов, дальше — offset=${RESULT_MAX}`)
  })
  it('the next part by offset; the last one says nothing more', () => {
    const text = 'x'.repeat(100) + 'y'.repeat(50)
    expect(clipText(text, 100, 100)).toBe('y'.repeat(50))
    expect(clipText(text, 0, 100)).toContain('offset=100')
  })
  it('past the end — said so', () => {
    expect(clipText('abc', 10)).toBe('…конец текста (всего 3 символов)')
  })
  it('cut on a line end when there is one near the limit', () => {
    const text = `${'a'.repeat(95)}\n${'b'.repeat(20)}`
    const out = clipText(text, 0, 100)
    expect(out.startsWith(`${'a'.repeat(95)}\n…`)).toBe(true)
    expect(out).toContain('offset=96')
  })
})
