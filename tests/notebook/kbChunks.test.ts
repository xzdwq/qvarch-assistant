import { describe, expect, it } from 'vitest'
import { KB_CHUNK_MAX, chunksOf, kbRef, maskPrivateBlocks, parseKbRef } from '../../src/shared/notebook/kbChunks'

const NOTE = ['# Вход', 'Как войти на стенд.', '', '```http name=login', 'POST /api/login', '```', '', '## Проверки', 'Что проверить после входа.'].join('\n')

describe('chunksOf', () => {
  it('cut by headings; a fenced block is a chunk of its own with its kind and name', () => {
    const c = chunksOf(NOTE)
    expect(c.map((x) => [x.heading, x.block, x.lineFrom, x.lineTo])).toEqual([
      ['Вход', undefined, 1, 2],
      ['Вход', { kind: 'http', name: 'login' }, 4, 6],
      ['Проверки', undefined, 8, 9],
    ])
    expect(c[1].text).toBe('```http name=login\nPOST /api/login\n```')
  })
  it('text before any heading — a chunk without a heading; an unclosed fence runs to the end', () => {
    const c = chunksOf('вступление\n~~~sql\nselect 1')
    expect(c).toEqual([
      { heading: '', lineFrom: 1, lineTo: 1, text: 'вступление' },
      { heading: '', block: { kind: 'sql' }, lineFrom: 2, lineTo: 3, text: '~~~sql\nselect 1' },
    ])
  })
  it('a fence without a language is code', () => {
    expect(chunksOf('```\nx\n```')[0].block).toEqual({ kind: 'code' })
  })
  it('a line longer than a piece is several pieces of that line; a run without spaces keeps only its start', () => {
    const line = `${'слово '.repeat(600)}конец`
    const c = chunksOf(`начало\n${line}\nпосле`)
    expect(c.every((x) => x.text.length <= KB_CHUNK_MAX)).toBe(true)
    expect(c.filter((x) => x.lineFrom === 2 && x.lineTo === 2).map((x) => x.text).join(' ')).toBe(line)
    expect(c.at(-1)).toMatchObject({ lineFrom: 3, lineTo: 3, text: 'после' })
    const data = chunksOf(`до ${'A'.repeat(20_000)} хвост`)
    expect(data.length).toBeLessThanOrEqual(3)
    expect(data.at(-1)!.text).toBe('хвост')
    expect(chunksOf(' '.repeat(5000) + 'x').map((x) => x.text.trim())).toEqual(['x'])
  })
  it('a long piece is cut by lines, none over the limit', () => {
    const line = 'а'.repeat(100)
    const c = chunksOf(['# Длинное', ...Array.from({ length: 40 }, () => line)].join('\n'))
    expect(c.length).toBeGreaterThan(2)
    expect(c.every((x) => x.text.length <= KB_CHUNK_MAX)).toBe(true)
    expect(c[0].lineFrom).toBe(1)
    expect(c.at(-1)!.lineTo).toBe(41)
    for (let i = 1; i < c.length; i++) expect(c[i].lineFrom).toBe(c[i - 1].lineTo + 1)
    expect(c.every((x) => x.heading === 'Длинное')).toBe(true)
  })
  it("a chat's messages are not pieces (the AI does not read them in notes)", () => {
    const c = chunksOf('# Обсуждение\nвступление\n```chat\nсекретная переписка\n```\nпосле')
    expect(c.map((x) => x.text)).toEqual(['# Обсуждение\nвступление', 'после'])
    expect(maskPrivateBlocks('a\n```chatfeed\nx\ny\n```\nb')).toBe('a\n```chatfeed\n[чат]\n\n```\nb')
  })
  it('a block with hidden values is neither indexed nor read (its lines kept)', () => {
    const note = '# Доступ\nвход\n```json name=acc hide=password\n{"password": "s3cret-value"}\n```\nпосле'
    expect(chunksOf(note).map((x) => x.text).join('\n')).not.toContain('s3cret-value')
    expect(chunksOf('```yaml hide\ntoken: abc\n```').map((x) => x.text).join('\n')).not.toContain('abc')
    const masked = maskPrivateBlocks(note)
    expect(masked).not.toContain('s3cret-value')
    expect(masked.split('\n')).toHaveLength(note.split('\n').length)
    expect(masked.split('\n')[3]).toBe('[скрыто]')
  })
  it('a word like «hide» inside a name is not a hide mark', () => {
    expect(chunksOf('```json name=hideout\n{"a": 1}\n```').map((x) => x.text).join('\n')).toContain('"a": 1')
  })
  it('an empty note — no chunks', () => {
    expect(chunksOf('\n\n')).toEqual([])
  })
})

describe('kbRef', () => {
  it('a ref and back', () => {
    expect(kbRef('Папка/Заметка.md', 10, 24)).toBe('Папка/Заметка.md#L10-L24')
    expect(parseKbRef(kbRef('Папка/Заметка.md', 10, 24))).toEqual({ path: 'Папка/Заметка.md', lineFrom: 10, lineTo: 24 })
    expect(parseKbRef('a.md#L7')).toEqual({ path: 'a.md', lineFrom: 7, lineTo: 7 })
  })
  it('no lines — the path only; a # in the name — the last #L is the lines', () => {
    expect(parseKbRef('Заметка.md')).toEqual({ path: 'Заметка.md' })
    expect(parseKbRef('C# и #теги.md#L3-L5')).toEqual({ path: 'C# и #теги.md', lineFrom: 3, lineTo: 5 })
    expect(parseKbRef('C# заметка.md')).toEqual({ path: 'C# заметка.md' })
  })
})
