import { describe, expect, it } from 'vitest'
import { PW_GUIDE } from '../../src/notebook/blocks/pw/ai'
import { QA_CHECKS } from '../../src/shared/qaChecks'

describe('the ready checks as the AI is told of them', () => {
  it('the guide names every check (id and name) and sends for one in full — no check’s text in it', () => {
    for (const k of QA_CHECKS) {
      expect(PW_GUIDE, k.id).toContain(`${k.id} — ${k.label}`)
      expect(PW_GUIDE, k.id).not.toContain(k.hint)
      if (k.ai) expect(PW_GUIDE, k.id).not.toContain(k.ai)
    }
    expect(PW_GUIDE).toContain('pw_check_about')
  })
  it('what a check tells the AI beyond its hint is its own (said, when said, in a line)', () => {
    for (const k of QA_CHECKS) if (k.ai !== undefined) expect(k.ai.trim(), k.id).not.toBe('')
  })
})
