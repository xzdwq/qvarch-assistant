import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openGraphDb } from '../../src/main/vault/graphDb'
import { VaultGraph } from '../../src/main/vault/vaultGraph'
import { testDir } from '../testTemp'

/** A notebook on disk with its graph (the files listed from what was written). */
function notebook() {
  const data = testDir('graph-')
  const root = join(data, 'vault')
  const files = new Set<string>()
  const graph = new VaultGraph(data, { abs: (rel) => join(root, rel), files: () => [...files] })
  const put = (rel: string, text: string) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true })
    writeFileSync(join(root, rel), text)
    files.add(rel)
  }
  const write = (rel: string, text: string) => {
    put(rel, text)
    graph.touched(rel)
  }
  const move = (from: string, to: string) => {
    mkdirSync(dirname(join(root, to)), { recursive: true })
    renameSync(join(root, from), join(root, to))
    files.delete(from)
    files.add(to)
    graph.moved(from, to)
  }
  const remove = (rel: string) => {
    rmSync(join(root, rel))
    files.delete(rel)
    graph.removed(rel)
  }
  return { graph, put, write, move, remove }
}

describe('the notebook’s graph', () => {
  let close: (() => void) | undefined
  afterEach(() => close?.())

  it('links resolved when asked: by name, by path; a note made later is found then', () => {
    const n = notebook()
    close = () => n.graph.close()
    n.write('Работа/План.md', 'см. [[Итоги]] и [[План]]')
    n.write('Заметки.md', '[[Работа/Итоги|итоги]]')
    expect(n.graph.backlinks('Работа/Итоги.md')).toEqual([])
    n.write('Работа/Итоги.md', '[[Итоги#x]]')
    expect(n.graph.backlinks('Работа/Итоги.md').sort()).toEqual(['Заметки.md', 'Работа/План.md'])
  })

  it('related by what they work with and their tags, with why', () => {
    const n = notebook()
    close = () => n.graph.close()
    n.write('a.md', '#релиз\n```sql db=main\nSELECT * FROM orders\n```')
    n.write('b.md', '```sql db=main\nINSERT INTO orders VALUES (1)\n```')
    n.write('c.md', 'про #релиз')
    n.write('d.md', 'ничего общего')
    const { related } = n.graph.related('a.md')
    expect(related.map((r) => r.path).sort()).toEqual(['b.md', 'c.md'])
    expect(related.find((r) => r.path === 'b.md')?.reasons[0]).toMatchObject({ kind: 'table', label: 'orders', type: 'writes' })
  })

  it('a note saved right after the start does not cancel the start’s check of the others', () => {
    vi.useFakeTimers()
    try {
      const n = notebook()
      close = () => n.graph.close()
      // (there before the start, not told of)
      n.put('old.md', '#старый')
      n.graph.start()
      vi.advanceTimersByTime(1000)
      n.write('new.md', '#новый')
      vi.advanceTimersByTime(30_000)
      expect(n.graph.tags().map((t) => t.name).sort()).toEqual(['новый', 'старый'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('a rename moves the rows (nothing read again); a delete drops them', () => {
    const n = notebook()
    close = () => n.graph.close()
    n.write('Папка/a.md', '#общий')
    n.write('b.md', '#общий')
    expect(n.graph.related('b.md').related.map((r) => r.path)).toEqual(['Папка/a.md'])
    n.move('Папка/a.md', 'Другая/a.md')
    expect(n.graph.related('b.md').related.map((r) => r.path)).toEqual(['Другая/a.md'])
    n.remove('Другая/a.md')
    expect(n.graph.related('b.md').related).toEqual([])
  })

  it('a search: #tag finds the nested ones; a table / a path by its name', () => {
    const n = notebook()
    close = () => n.graph.close()
    n.write('a.md', '#проект/модуль')
    n.write('b.md', '```http\nGET {{base}}/api/orders/1\n```')
    expect([...n.graph.search('#проект').keys()]).toEqual(['a.md'])
    expect(n.graph.search('/api/orders').get('b.md')?.[0]).toMatchObject({ kind: 'endpoint' })
    expect(n.graph.tags()).toEqual([{ name: 'проект/модуль', label: 'проект/модуль', count: 1 }])
    n.write('c.md', '#1')
    expect([...n.graph.search('#1').keys()]).toEqual(['c.md'])
  })

  it('what a note hides is not in the graph: its tables, its addresses (the other edges at their lines)', () => {
    const n = notebook()
    close = () => n.graph.close()
    n.write('a.md', ['```sql hide', 'select *', 'from secret_table', '```', '```http hide=token', 'GET https://hidden.example.com/secret-path', '```', '```sql', 'select * from orders', '```'].join('\n'))
    n.write('b.md', '```sql\nselect * from secret_table\n```')
    n.write('crlf.md', '```sql hide\r\nselect * from other_secret\r\n```\r\n')
    expect([...n.graph.search('secret_table').keys()]).toEqual(['b.md'])
    expect(n.graph.search('other_secret').size).toBe(0)
    expect(n.graph.search('/secret-path').size).toBe(0)
    expect(n.graph.search('hidden.example.com').size).toBe(0)
    expect([...n.graph.search('orders').keys()]).toEqual(['a.md'])
  })

  it('notes with the same kind of block or the same emoji are not related by that', () => {
    const n = notebook()
    close = () => n.graph.close()
    n.write('a.md', '😀\n```sql\nselect 1\n```')
    n.write('b.md', '😀\n```sql\nselect 2\n```')
    expect(n.graph.related('a.md').related).toEqual([])
  })
})

describe('the index file', () => {
  it('one of another version is made anew: nothing of the old one stays, not even in the file', () => {
    const file = join(testDir('graph-old-'), 'graph.db')
    const old = new DatabaseSync(file)
    old.exec(`CREATE TABLE edges (path TEXT, type TEXT, kind TEXT, name TEXT, label TEXT, line INTEGER);
      INSERT INTO edges VALUES ('a.md', 'reads', 'table', 'secret_table', 'secret_table', 1);
      PRAGMA user_version = 5;`)
    old.close()
    const db = openGraphDb(file)
    expect(db.prepare('SELECT count(*) AS n FROM edges').get()).toEqual({ n: 0 })
    db.close()
    expect(readFileSync(file).includes('secret_table')).toBe(false)
  })
  it('a broken one is made anew', () => {
    const file = join(testDir('graph-broken-'), 'graph.db')
    writeFileSync(file, 'not a database at all, only some text '.repeat(50))
    const db = openGraphDb(file)
    expect(db.prepare('SELECT count(*) AS n FROM docs').get()).toEqual({ n: 0 })
    db.close()
  })
})
