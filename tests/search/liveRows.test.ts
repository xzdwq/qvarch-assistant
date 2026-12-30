import { describe, expect, it } from 'vitest'
import { APP_ACTIONS, appAction } from '../../src/renderer/src/app/search/actions/appActions'
import type { AppAction } from '../../src/shared/actions/action'
import type { Bookmark } from '../../src/shared/browser/tabs'
import { bookmarkHits } from '../../src/shared/search/bookmarkHits'
import { liveRow, type LiveKind } from '../../src/shared/search/liveRows'
import { spokenGroups, type ActionBench } from '../../src/shared/search/planRows'
import { once, resultGroups } from '../../src/shared/search/rows'

const bench: ActionBench = { all: APP_ACTIONS, get: appAction }
const kind: LiveKind = { id: 'bookmarks', icon: 'star', gives: 'url', does: 'browser.open', verb: 'открыть' }
const url = 'https://example.com/a'
const page = (id: string, title: string): Bookmark => ({ id, title, url })
const tree: Bookmark[] = [
  { id: 'f1', title: 'Работа', children: [page('b1', 'Отчёт')] },
  { id: 'f2', title: 'Чтение', children: [page('b2', 'Отчёт позже')] },
  { id: 'f3', title: 'Пустая', children: [] },
]

describe('the bookmarks in the line', () => {
  it('one page kept in two folders is in both of them', () => {
    const rows = once([{ key: 'b', title: '', rows: bookmarkHits(tree, '').map((h) => liveRow(kind, h, bench)) }], new Set())[0].rows
    expect(rows.map((r) => [r.title, r.depth])).toEqual([['Работа', 0], ['Отчёт', 1], ['Чтение', 0], ['Отчёт позже', 1], ['Пустая', 0]])
    for (const r of [rows[1], rows[3]]) expect(r.pick).toEqual({ do: 'plan', plan: [{ do: 'browser.open', with: { url } }] })
  })
  it('by words — the pages found, each with its folder', () => {
    expect(bookmarkHits(tree, 'позже').map((h) => [h.title, h.place])).toEqual([['Отчёт позже', 'Чтение']])
    expect(bookmarkHits(tree, 'нет такого')).toEqual([])
  })
})

describe('«Ещё N» of a kind', () => {
  it('keeps the words: the rest of what they found is shown, not all of the kind', () => {
    const [g] = resultGroups({ groups: [{ kind: 'note', hits: [{ id: 'note:А.md', kind: 'note', title: 'А' }], more: 7 }] }, [])
    expect(g.rows.at(-1)!.label).toMatchObject({ id: 'kind:note', keepsWords: true })
    expect(g.rows[0].label!.keepsWords).toBeUndefined()
  })
})

describe('one word many actions share, a value after it', () => {
  it('is offered of any owner, a new kind of them too; a note’s ready components — not', () => {
    const made = (id: string, home: string, more: Partial<AppAction> = {}): AppAction => ({ id, home, title: `Новое ${id}`, words: ['создать'], about: 'что-то новое', icon: 'x', risk: 'write', ai: true, takes: { name: { title: 'название', type: 'text' } }, ...more })
    const all = [made('a.new', 'section:a'), made('b.new', 'anything:b'), made('c.new', 'block:c', { ready: true })]
    const { loose } = spokenGroups('создать План', { all, get: (id) => all.find((a) => a.id === id) })
    expect(loose?.rows.map((r) => r.title)).toEqual(['Новое a.new: План', 'Новое b.new: План'])
  })
})
