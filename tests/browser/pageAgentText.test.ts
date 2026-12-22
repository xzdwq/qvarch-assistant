import { describe, expect, it } from 'vitest'
import { pageChangesText, scrolledText } from '../../src/shared/browser/pageAgentText'
import type { PageChanges } from '../../src/shared/browser/pageAgent'

const none: PageChanges = { settled: true, appeared: [], gone: [], toggled: [], added: [], addedChars: 0, removedChars: 0 }

describe('what an action changed, told to the agent', () => {
  it('a menu that opened: its items and its locator', () => {
    const t = pageChangesText({ ...none, appeared: [{ kind: 'menu', name: 'Статус', text: '', items: ['Новая', 'В работе'], loc: "page.getByRole('menu')" }], toggled: [{ what: 'button «Статус»', open: true }] })
    expect(t).toContain('Появилось:')
    expect(t).toContain("- меню «Статус»: Новая · В работе → page.getByRole('menu')")
    expect(t).toContain('button «Статус»: раскрыт')
  })
  it('a hint and new text', () => {
    const t = pageChangesText({ ...none, hint: 'Только цифры', added: ['Сохранено'], addedChars: 9 })
    expect(t).toContain('Подсказка элемента: Только цифры')
    expect(t).toContain('Новый текст (≈9 знаков): «Сохранено»')
  })
  it('a page drawn anew is not retold — read again', () => {
    expect(pageChangesText({ ...none, added: ['x'], addedChars: 50_000 })).toContain('page_read')
  })
  it('nothing changed — said so; still busy — said so', () => {
    expect(pageChangesText(none)).toContain('Видимых изменений нет')
    expect(pageChangesText({ ...none, settled: false }, { pending: 2 })).toContain('страница ещё меняется (ждали до предела) — page_wait, если ждёшь результата; идут запросы: 2')
  })
})

describe('where a scroll left the page', () => {
  it('an end, a start, the middle', () => {
    expect(scrolledText({ where: 'страница', top: 1200, height: 2000, view: 800, atStart: false, atEnd: true })).toBe('Прокручено: страница — конец (высота 2000px, экран 800px)')
    expect(scrolledText({ where: 'страница', top: 0, height: 2000, view: 800, atStart: true, atEnd: false })).toContain('начало')
    expect(scrolledText({ where: 'страница', top: 200, height: 2000, view: 800, atStart: false, atEnd: false })).toContain('50%')
  })
})
