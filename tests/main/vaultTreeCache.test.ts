import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { VaultTreeCache } from '../../src/main/vault/vaultTree'
import { VaultFiles } from '../../src/main/vault/vaultFiles'
import { compareTreeNodes, treeShowsPath } from '../../src/shared/vaultTree'
import type { VaultNode } from '../../src/shared/vault'
import { testDir } from '../testTemp'

const node = (path: string, dir = false): VaultNode => ({ path, name: path.split('/').pop()!.replace(/\.md$/, ''), dir, mtime: 0, ctime: 0, ...(dir ? { children: [] } : {}) })

describe('the vault tree kept between changes', () => {
  it('reads once while trusted, again after a change', () => {
    let reads = 0
    const cache = new VaultTreeCache(() => (reads++, [node('a.md')]), () => true)
    expect(cache.get()).toBe(cache.get())
    expect(cache.files()).toEqual(['a.md'])
    expect(reads).toBe(1)
    cache.stale()
    cache.files()
    expect(reads).toBe(2)
  })
  it('reads the disk every time when outside changes are not heard', () => {
    let reads = 0
    const cache = new VaultTreeCache(() => (reads++, []), () => false)
    cache.get()
    cache.get()
    cache.files()
    expect(reads).toBe(3)
  })
})

describe('what a change on disk means for the tree', () => {
  it('notes and folders change it; temp files and dot folders do not; a shared folder link does', () => {
    expect(treeShowsPath('Папка/Заметка.md')).toBe(true)
    expect(treeShowsPath('Папка')).toBe(true)
    expect(treeShowsPath('Заметка.md.tmp')).toBe(false)
    expect(treeShowsPath('.runs/a/b.json')).toBe(false)
    expect(treeShowsPath('.meta.json')).toBe(false)
    expect(treeShowsPath('Папка/.qa-space')).toBe(true)
    expect(treeShowsPath('.hidden/.qa-space')).toBe(false)
    expect(treeShowsPath('')).toBe(false)
  })
  it('sorts folders first, then names in natural order', () => {
    const list = [node('b10.md'), node('b2.md'), node('я', true), node('а.md')]
    // (the Russian order: Cyrillic before Latin)
    expect(list.sort(compareTreeNodes).map((n) => n.name)).toEqual(['я', 'а', 'b2', 'b10'])
  })
})

describe('own saves told without reading the file', () => {
  it('a file as our save left it is ours; changed outside — not', () => {
    const root = testDir('vault-')
    const files = new VaultFiles(root)
    files.write('Заметка.md', 'текст')
    expect(files.isOwnSave('Заметка.md')).toBe(true)
    expect(files.isOwnText('Заметка.md')).toBe(true)
    writeFileSync(join(root, 'Заметка.md'), 'другой текст')
    expect(files.isOwnSave('Заметка.md')).toBe(false)
    expect(files.isOwnText('Заметка.md')).toBe(false)
    expect(files.isOwnSave('Нет.md')).toBe(false)
  })
})
