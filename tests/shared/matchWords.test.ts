import { describe, expect, it } from 'vitest'
import { matchWeight, normal, otherLayout, queryStems } from '../../src/shared/things/matchWords'

const weight = (title: string, q: string, words = '') => matchWeight(title, words, queryStems(q), q)

describe('a query matched to a name', () => {
  it('the case and ё do not matter', () => {
    expect(normal('Тёмная')).toBe('темная')
    expect(weight('Тёмная тема', 'темная')).toBeGreaterThan(0)
  })
  it('typed in the other keyboard layout', () => {
    expect(otherLayout('ntvf')).toBe('тема')
    expect(otherLayout('реез')).toBe('http')
    expect(otherLayout('123')).toBeUndefined()
    // (the letters typed with Shift on the keys of the signs)
    expect(otherLayout(':bpym')).toBe('жизнь')
    expect(otherLayout('{jhjij')).toBe('хорошо')
    expect(otherLayout('тема http')).toBeUndefined()
  })
  it('a whole word, the name’s start, a word’s start, a part of a word — in this order', () => {
    const w = [weight('Общая тема', 'тема'), weight('Тематика встреч', 'тема'), weight('Новая тематика', 'тема'), weight('Подтематика', 'тема'), weight('Экспорт', 'тема')]
    expect([...w].sort((a, b) => b - a)).toEqual(w)
    expect(new Set(w).size).toBe(5)
    expect(w[4]).toBe(0)
  })
  it('a part of a word counts from three letters', () => {
    expect(weight('Экспорт', 'по')).toBe(0)
    expect(weight('Экспорт', 'пор')).toBeGreaterThan(0)
  })
  it('two words — both are needed, in the name or its words; their forms count', () => {
    expect(weight('Экспорт отчёта', 'экспорт план')).toBe(0)
    expect(weight('Экспорт отчёта', 'отчеты экспорта')).toBeGreaterThan(0)
    expect(weight('Экспорт', 'экспорт план', 'план работ')).toBeGreaterThan(0)
  })
  it('a task’s key is a whole word', () => {
    expect(weight('ABC-12 Экспорт', 'abc-12')).toBeGreaterThan(weight('ABC-120 Экспорт', 'abc-12'))
  })
  it('no words — nothing matches', () => {
    expect(weight('Экспорт', '!!')).toBe(0)
  })
})
