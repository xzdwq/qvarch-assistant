import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { THING_KINDS } from '../../src/shared/things/things'
import { spotValue, VALUE_TYPES, valueType } from '../../src/shared/values/values'

describe('the types of values', () => {
  it('every folder is a type; its example is read as itself; a type of things names a kind there is', () => {
    expect(VALUE_TYPES.map((t) => t.id).sort()).toEqual(readdirSync(join(__dirname, '../../src/shared/values'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort())
    for (const t of VALUE_TYPES) {
      expect(t.title.length, t.id).toBeGreaterThan(0)
      expect(t.read(t.example), t.id).toBeDefined()
      if (t.thing) expect(THING_KINDS.some((k) => k.id === t.thing), `${t.id} → ${t.thing}`).toBe(true)
    }
    expect(() => valueType('нет')).toThrow('нет')
  })
  it('an address: with a scheme, a host of a site, localhost, an IP — not a file, a version, a number', () => {
    const url = valueType('url')
    expect(url.read('example.com')).toBe('https://example.com')
    expect(url.read('localhost:3000/a')).toBe('http://localhost:3000/a')
    expect(url.read('10.0.0.1:8080')).toBe('http://10.0.0.1:8080')
    expect(url.read('https://a.example/b?c=1')).toBe('https://a.example/b?c=1')
    expect(url.read('example.md/docs')).toBe('https://example.md/docs')
    // (a page is an address whatever its own name ends with)
    expect(url.read('example.com/docs/index.html')).toBe('https://example.com/docs/index.html')
    expect(url.read('example.com/a.pdf?page=2')).toBe('https://example.com/a.pdf?page=2')
    for (const no of ['имя.md', 'main.ts', '1.5', 'v1.2.3', 'e.g.', 'слово', 'a b.com', 'javascript:alert(1)', 'file:///c:/a']) expect(url.read(no), no).toBeUndefined()
  })
  it('a number, a day, a yes or no', () => {
    expect(valueType('number').read('1,5')).toBe(1.5)
    expect(valueType('number').read('много')).toBeUndefined()
    expect(valueType('date').read('31.12.2026')).toBe('2026-12-31')
    expect(valueType('date').read('2026-02-30')).toBeUndefined()
    expect(valueType('flag').read('выкл')).toBe(false)
  })
  it('what stands out in a query, and the words left', () => {
    expect(spotValue('example.com проверка')).toEqual({ type: 'url', value: 'https://example.com', rest: 'проверка' })
    expect(spotValue('проверка example.com')).toMatchObject({ type: 'url', rest: 'проверка' })
    expect(spotValue('abc-12')).toEqual({ type: 'task', value: 'ABC-12', rest: '' })
    expect(spotValue('заметка 😀')).toEqual({ type: 'emoji', value: '😀', rest: 'заметка' })
    expect(spotValue('тема 2026')).toBeUndefined()
    expect(spotValue('')).toBeUndefined()
  })
})
