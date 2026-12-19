import { describe, expect, it } from 'vitest'
import { parseLocator } from '../../src/shared/browser/locator'
import { waitFor } from '../../src/shared/agent/waitFor'

describe('browser: a locator as page_look gives it, taken apart', () => {
  it('by role and name (exact or not)', () => {
    expect(parseLocator(`page.getByRole('button', { name: 'Сохранить' })`)).toEqual([{ by: 'role', role: 'button', name: 'Сохранить' }])
    expect(parseLocator(`page.getByRole("link", { name: "Да", exact: true })`)).toEqual([{ by: 'role', role: 'link', name: 'Да', exact: true }])
  })
  it('by text, label, placeholder, test id, css', () => {
    expect(parseLocator(`page.getByText('Войти', { exact: true })`)).toEqual([{ by: 'text', text: 'Войти', exact: true }])
    expect(parseLocator(`page.getByLabel('Почта')`)).toEqual([{ by: 'label', text: 'Почта' }])
    expect(parseLocator(`page.getByPlaceholder('Поиск')`)).toEqual([{ by: 'placeholder', text: 'Поиск' }])
    expect(parseLocator(`page.getByTestId('save-btn')`)).toEqual([{ by: 'testid', id: 'save-btn' }])
    expect(parseLocator(`page.locator('#main > .row')`)).toEqual([{ by: 'css', css: '#main > .row' }])
  })
  it('a chain: a row by its text, the n-th, a field inside', () => {
    const steps = parseLocator(`page.locator('tr').filter({ has: page.getByText('Иван', { exact: true }) }).nth(1).locator('input')`)
    expect(steps).toEqual([
      { by: 'css', css: 'tr' },
      { by: 'has', inner: [{ by: 'text', text: 'Иван', exact: true }] },
      { by: 'nth', n: 1 },
      { by: 'css', css: 'input' },
    ])
  })
  it('a test id by a pattern', () => {
    expect(parseLocator(`page.getByTestId(/^row[-_]\\d+$/)`)).toEqual([{ by: 'testid', re: '^row[-_]\\d+$' }])
  })
  it('quotes and escapes inside strings', () => {
    expect(parseLocator(`page.getByText('It\\'s', { exact: true })`)).toEqual([{ by: 'text', text: "It's", exact: true }])
  })
  it('plain words: a text to click', () => {
    expect(parseLocator('Сохранить')).toEqual([{ by: 'text', text: 'Сохранить' }])
  })
  it('a broken one: said what is wrong', () => {
    expect(() => parseLocator(`page.getByRole('button'`)).toThrow(/локатор/i)
    expect(() => parseLocator(`page.frobnicate('x')`)).toThrow(/frobnicate/)
  })
})

describe('waiting for something to appear', () => {
  it('found on the third look', async () => {
    let n = 0
    expect(await waitFor(() => (++n >= 3 ? 'есть' : undefined), { timeoutMs: 1000, stepMs: 5 })).toBe('есть')
  })
  it('not in time — said so', async () => {
    await expect(waitFor(() => undefined, { timeoutMs: 30, stepMs: 5, what: 'Встроенный браузер не открылся' })).rejects.toThrow('Встроенный браузер не открылся за 0 с')
  })
  it('stopped — said so', async () => {
    const ac = new AbortController()
    const p = waitFor(() => undefined, { timeoutMs: 1000, stepMs: 5, signal: ac.signal })
    ac.abort()
    await expect(p).rejects.toThrow('Остановлено')
  })
})
