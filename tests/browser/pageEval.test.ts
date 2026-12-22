import { describe, expect, it } from 'vitest'
import { pageEvalCode, pageEvalSyntaxError, pageEvalText, type PageEvalOut } from '../../src/shared/browser/pageEval'

/** The wrapped script run as a page would run it. */
const run = (js: string): Promise<PageEvalOut> => (0, eval)(pageEvalCode(js)) as Promise<PageEvalOut>

describe('an agent’s script for a page', () => {
  it('a syntax error is found before it goes; a good script parses', () => {
    expect(pageEvalSyntaxError('return [1, 2')).toBeTruthy()
    expect(pageEvalSyntaxError('const a = await Promise.resolve(1); return a')).toBeUndefined()
  })
  it('its value as text: a string as it is, an object as JSON, nothing — said', async () => {
    expect(pageEvalText(await run("return 'abc'"))).toBe('abc')
    expect(pageEvalText(await run('return { a: 1 }'))).toBe('{\n "a": 1\n}')
    expect(pageEvalText(await run('const x = 1'))).toBe('Выполнено (ничего не вернуло)')
  })
  it('what it throws comes back in words', async () => {
    expect(() => pageEvalText({ e: 'x' })).toThrow('Скрипт упал: x')
    const out = await run("throw new Error('нет элемента')")
    expect('e' in out && out.e).toContain('нет элемента')
  })
  it('a cycle is no failure; a script ending in a comment still runs', async () => {
    expect(pageEvalText(await run('const a = {}; a.a = a; return a'))).toBe('[object Object]')
    expect(pageEvalText(await run('return 5 // the answer'))).toBe('5')
  })
})
