import { describe, expect, it } from 'vitest'
import { blockLabel, shownTextOf } from '../../src/notebook/domain/blockLabel'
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

describe("a component's text as it is seen (copied from the reading mode)", () => {
  it('a fence — its body; one that hides its values — nothing', () => {
    expect(shownTextOf('sql', '```sql\nselect 1\n```')).toBe('select 1')
    expect(shownTextOf('values', '```values hide\ntoken = abc\n```')).not.toContain('abc')
  })
  it('a table — its cells by tabs, a callout — its words without the signs', () => {
    expect(shownTextOf('table', '| a | b |\n|---|---|\n| 1 | 2 |')).toBe('a\tb\n1\t2')
    expect(shownTextOf('callout', '> [!info] Важно\n> текст')).toBe('Важно\nтекст')
  })
  it('a picture has no text', () => {
    expect(shownTextOf('image', '![[.images/a.png|300]]')).toBe('')
  })
})
