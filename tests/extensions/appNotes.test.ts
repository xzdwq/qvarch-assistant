import { describe, expect, it, vi } from 'vitest'
import { actions } from '../../src/main/extensions/app/notes'
import { pickProfile } from '../../src/shared/extensions/pickProfile'
import type { AppHost, CallFrom } from '../../src/main/extensions/appHost'

const from: CallFrom = { extId: 'x', name: 'Моё', signal: new AbortController().signal }
const SECRET = '```json name=login hide=password\n{ "password": "настоящий-пароль" }\n```\n'
/** A notebook of one note, its window's operations played. */
function host(over: Partial<AppHost> = {}) {
  const notes: Record<string, string> = { 'Папка/Заметка.md': SECRET }
  const ui = vi.fn(async (op: string, a: Record<string, any>): Promise<any> => {
    switch (op) {
      case 'read':
        await Promise.resolve()
        return notes[a.path]
      case 'write':
        return void (notes[a.path] = a.text)
      case 'create':
        notes[`${a.dir}/${a.name}.md`] = a.text
        return `${a.dir}/${a.name}.md`
      case 'htmlToMd':
        return { md: '![](https://s.test/1.png) ![](https://s.test/2.png) [1](https://s.test/1.png)', images: ['https://s.test/1.png', 'https://s.test/2.png'] }
      default:
        throw new Error(op)
    }
  })
  const h = {
    ui,
    tree: () => [{ name: 'Папка', path: 'Папка', dir: true, children: [{ name: 'Заметка', path: 'Папка/Заметка.md', dir: false }] }, ...Object.entries({ a: 'https://s.test/?a=1&b=2', b: ['x', 'https://s.test/?a=1&b=2'], c: 'https://s.test/?a=1' }).map(([n, source]) => ({ name: n, path: `${n}.md`, dir: false, props: { source } }))],
    image: vi.fn(async (url: string) => {
      if (url.includes('2')) throw new Error('404')
      return '.images/one.png'
    }),
    ...over,
  } as unknown as AppHost
  return { h, ui, notes }
}

describe('ext.app.notes', () => {
  it('a note made quietly, its properties first', async () => {
    const { h, ui } = host()
    await expect(actions.create(h, from, { folder: '/Папка/', name: 'Отчёт', text: 'Текст', props: { source: 'https://s.test/?a=1', tags: ['a'] } })).resolves.toBe('Папка/Отчёт.md')
    const a = ui.mock.calls[0][1]
    expect(a.quiet).toBe(true)
    expect(a.text).toMatch(/^---\nsource: .*https:\/\/s\.test\/\?a=1.*\n/)
    expect(a.text).toContain('Текст')
    await expect(actions.create(h, from, { text: 'x' })).rejects.toThrow('name')
  })
  it('added at the end: hidden values stay real; read gives them masked', async () => {
    const { h, notes } = host()
    await actions.append(h, from, 'Папка/Заметка', 'ещё')
    expect(notes['Папка/Заметка.md']).toBe(`${SECRET.trimEnd()}\n\nещё\n`)
    const read = await actions.read(h, from, 'Папка/Заметка.md')
    expect(read).not.toContain('настоящий-пароль')
    expect(read).toContain('ещё')
  })
  it('two at once — both are there', async () => {
    const { h, notes } = host()
    await Promise.all([actions.append(h, from, 'Папка/Заметка.md', 'раз'), actions.append(h, from, 'Папка/Заметка.md', 'два')])
    expect(notes['Папка/Заметка.md']).toContain('раз\n\nдва')
  })
  it('no such note — an error, none is made', async () => {
    const { h, ui } = host()
    await expect(actions.append(h, from, 'Нет такой', 'x')).rejects.toThrow()
    expect(ui.mock.calls.some(([op]) => op !== 'read')).toBe(false)
  })
  it('found by a property’s whole value', async () => {
    expect(await actions.find(host().h, from, { prop: 'source', value: 'https://s.test/?a=1&b=2' })).toEqual(['a.md', 'b.md'])
  })
  it('a page’s pictures kept in the notebook; one not to be had stays a link', async () => {
    const { h } = host()
    expect(await actions.fromHtml(h, from, { html: '<p>', baseUrl: 'https://s.test/' })).toBe('![[.images/one.png]]\n\n![](https://s.test/2.png) [1](https://s.test/1.png)')
    const none = host()
    await actions.fromHtml(none.h, from, { html: '<p>', baseUrl: 'https://s.test/', images: false })
    expect(none.h.image).not.toHaveBeenCalled()
    await expect(actions.fromHtml(h, from, { html: '<p>', baseUrl: 'file:///c:/' })).rejects.toThrow('baseUrl')
  })
})

describe('pickProfile', () => {
  const two = [{ id: '1', name: 'Быстрый' }, { id: '2', name: 'Умный' }]
  it('the only one; one by its name; else — said which there are', () => {
    expect(pickProfile([two[0]])).toBe('1')
    expect(pickProfile(two, ' умный ')).toBe('2')
    expect(() => pickProfile(two)).toThrow('Быстрый, Умный')
    expect(() => pickProfile(two, 'x')).toThrow('Быстрый, Умный')
    expect(() => pickProfile([])).toThrow('Добавьте профиль ИИ в настройках')
  })
})
