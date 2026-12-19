import { describe, expect, it } from 'vitest'
import { BUILTIN_GUIDES } from '../../src/shared/agent/harness/builtinGuides'
import { GUIDE_BODY_MAX, GUIDE_TITLE_MAX, isGuideId } from '../../src/shared/agent/harness/guides'

describe('the built-in instructions', () => {
  it('ids unique and in latin', () => {
    const ids = BUILTIN_GUIDES.map((g) => g.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(isGuideId(id) && /^[a-z][a-z0-9-]*$/.test(id), id).toBe(true)
  })
  it('the app scenarios are there', () => {
    expect(BUILTIN_GUIDES.map((g) => g.id)).toEqual(expect.arrayContaining(['browser-extension', 'fill-day', 'site-check', 'task-describe', 'kb-research']))
  })
  it('a summary a line (≤ 120), a title and a body within the limits', () => {
    for (const g of BUILTIN_GUIDES) {
      expect(g.summary.length, g.id).toBeLessThanOrEqual(120)
      expect(g.title.length, g.id).toBeLessThanOrEqual(GUIDE_TITLE_MAX)
      expect(g.body.length, g.id).toBeLessThanOrEqual(GUIDE_BODY_MAX)
    }
  })
  it('the scenarios name only tools that exist (no old search tools)', () => {
    for (const g of BUILTIN_GUIDES) expect(g.body, g.id).not.toMatch(/notes_search|note_related/)
  })
})
