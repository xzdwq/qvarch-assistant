import { describe, expect, it } from 'vitest'
import { AI_TITLE_MAX, cleanTitle, wantsTitle } from '../../src/shared/agent/chatTitle'

describe('a chat named by its AI', () => {
  it('only one with the name it was made with (or none)', () => {
    expect(wantsTitle('Новый чат')).toBe(true)
    expect(wantsTitle('Чат')).toBe(true)
    expect(wantsTitle('  ')).toBe(true)
    expect(wantsTitle('Отчёт за неделю')).toBe(false)
  })
  it("the model's words: one line, no quotes, no label, no closing dot", () => {
    expect(cleanTitle('«Настройка прокси».')).toBe('Настройка прокси')
    expect(cleanTitle('\n  Название: "Разбор логов"\nещё строка')).toBe('Разбор логов')
    expect(cleanTitle('   ')).toBe('')
  })
  it('a long one cut to fit', () => {
    const t = cleanTitle('слово '.repeat(40))
    expect(t.length).toBe(AI_TITLE_MAX)
    expect(t.endsWith('…')).toBe(true)
  })
})
