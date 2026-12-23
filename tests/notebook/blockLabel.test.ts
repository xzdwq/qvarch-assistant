import { describe, expect, it } from 'vitest'
import { blockLabel } from '../../src/notebook/domain/blockLabel'
import { blockSpec } from '../../src/notebook/blocks/specs'

describe("a component's name in the minimap", () => {
  it('its kind’s title, its own name after it', () => {
    expect(blockLabel('http', '```http name=getUser\nGET https://example.test/\n```')).toBe(`${blockSpec('http').title} · getUser`)
  })
  it('no name — the title alone', () => {
    expect(blockLabel('sql', '```sql\nselect 1\n```')).toBe(blockSpec('sql').title)
  })
  it('a component of lines (no fence) — the title', () => {
    expect(blockLabel('table', '| a | b |\n|---|---|\n| 1 | 2 |')).toBe(blockSpec('table').title)
  })
})
