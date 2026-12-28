import { describe, expect, it } from 'vitest'
import { FIND_LIMIT, findProblem, foundLabel, isFindKey, NOTHING_FOUND, textToFind } from '../../src/shared/terminalFind'

const query = (text: string, regex = false) => ({ text, regex, matchCase: false })
const key = (over: Partial<Parameters<typeof isFindKey>[0]> = {}) => ({ key: 'f', code: 'KeyF', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, ...over })

describe("the search in the terminals' output", () => {
  it('a broken expression or one matching nothing at all is told, plain text never is', () => {
    expect(findProblem(query('(', true))).toMatch(/Ошибка/)
    expect(findProblem(query('a*', true))).toMatch(/пустой/)
    expect(findProblem(query('err\\w+', true))).toBeUndefined()
    expect(findProblem(query('('))).toBeUndefined()
    expect(findProblem(query('', true))).toBeUndefined()
  })

  it('the count: the current of all, only all when it is not among them, «1000+» at the limit', () => {
    expect(foundLabel(query(''), NOTHING_FOUND)).toBe('')
    expect(foundLabel(query('x'), NOTHING_FOUND)).toBe('нет совпадений')
    expect(foundLabel(query('('  , true), NOTHING_FOUND)).toBe('ошибка')
    expect(foundLabel(query('x'), { index: 2, count: 17 })).toBe('3 / 17')
    expect(foundLabel(query('x'), { index: -1, count: 17 })).toBe('17')
    expect(foundLabel(query('x'), { index: -1, count: FIND_LIMIT })).toBe('1000+')
  })

  it('one selected line is searched, several are not; escaped for an expression', () => {
    expect(textToFind('  a.ts(12) ', false)).toBe('a.ts(12)')
    expect(textToFind('a.ts(12)', true)).toBe('a\\.ts\\(12\\)')
    expect(textToFind('one\ntwo', false)).toBe('')
    expect(textToFind('  ', false)).toBe('')
  })

  it('Ctrl+F opens it in any layout; a full-screen program keeps Ctrl+F, not Ctrl+Shift+F', () => {
    expect(isFindKey(key(), false)).toBe(true)
    expect(isFindKey(key({ key: 'а' }), false)).toBe(true)
    expect(isFindKey(key(), true)).toBe(false)
    expect(isFindKey(key({ shiftKey: true }), true)).toBe(true)
    expect(isFindKey(key({ ctrlKey: false }), false)).toBe(false)
    expect(isFindKey(key({ altKey: true }), false)).toBe(false)
  })
})
