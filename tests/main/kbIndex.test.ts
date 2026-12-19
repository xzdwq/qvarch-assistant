import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { GraphStore } from '../../src/main/vault/graphStore'
import { chunksOf } from '../../src/shared/notebook/kbChunks'
import { kbMatch } from '../../src/shared/notebook/kbQuery'

let dir = ''
let store: GraphStore
const put = (path: string, text: string) => store.put(path, 'h', 's', undefined, [], chunksOf(text))
const find = (q: string) => store.kbSearch(kbMatch(q)!, 10)

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'qa-kb-'))
  store = new GraphStore(join(dir, 'graph.db'))
})
afterEach(() => {
  store.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('the knowledge base index', () => {
  it('a word form finds the piece, with its lines, its note and its block', () => {
    put('Браузер/Плеер.md', '# Плеер\nКнопки управления.\n\n## Расширения\nКак сделать расширение для сайта.\n\n```js name=player\nqa.send(1)\n```')
    put('Другое.md', '# Другое\nничего общего')
    const hits = find('расширения')
    expect(hits[0]).toMatchObject({ path: 'Браузер/Плеер.md', title: 'Плеер', heading: 'Расширения', lineFrom: 4, lineTo: 5 })
    // a block is found by its name too
    expect(find('player')[0]).toMatchObject({ block: { kind: 'js', name: 'player' } })
    expect(find('отсутствующее')).toEqual([])
    expect(find('qa send')[0]).toMatchObject({ block: { kind: 'js', name: 'player' }, lineFrom: 7, lineTo: 9 })
  })
  it('a title word counts more than a word in the text', () => {
    put('Деплой.md', '# Шаги\nпросто текст')
    put('Заметка.md', '# Шаги\nтут про деплой написано')
    expect(find('деплой')[0].path).toBe('Деплой.md')
  })
  it('a note put again — its old pieces gone', () => {
    put('a.md', 'старое слово')
    put('a.md', 'новое слово')
    expect(find('старое')).toEqual([])
    expect(find('новое')).toHaveLength(1)
  })
  it('renamed (a folder too) — found under the new path and title; removed — not found', () => {
    put('Папка/Старое имя.md', 'уникальныйтермин')
    store.rename('Папка', 'Новая')
    expect(find('уникальныйтермин')[0]).toMatchObject({ path: 'Новая/Старое имя.md', title: 'Старое имя' })
    store.rename('Новая/Старое имя.md', 'Новая/Новое имя.md')
    expect(find('уникальныйтермин')[0]).toMatchObject({ path: 'Новая/Новое имя.md', title: 'Новое имя' })
    store.remove('Новая')
    expect(find('уникальныйтермин')).toEqual([])
  })
})
