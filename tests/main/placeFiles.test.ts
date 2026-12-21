import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { findInPlace, isInside, listPlace, pathInRoots, readPlaceText } from '../../src/main/agent/placeFiles'
import { cleanPlace, listingText, nameMatcher, placeName, withPlace } from '../../src/shared/agent/places'
import { testDir } from '../testTemp'

/** A project folder: src/a.ts, src/b.ts, README.md, a package folder, a binary file; another folder beside it. */
function project() {
  const base = testDir('places-')
  const root = join(base, 'proj')
  mkdirSync(join(root, 'src'), { recursive: true })
  mkdirSync(join(root, 'node_modules', 'x'), { recursive: true })
  writeFileSync(join(root, 'src', 'a.ts'), 'export const a = 1\n')
  writeFileSync(join(root, 'src', 'b.ts'), 'b')
  writeFileSync(join(root, 'README.md'), 'Проект')
  writeFileSync(join(root, 'node_modules', 'x', 'c.ts'), 'c')
  writeFileSync(join(root, 'bin.dat'), Buffer.from([1, 0, 2]))
  const outside = join(base, 'secret')
  mkdirSync(outside)
  writeFileSync(join(outside, 'key.txt'), 'нельзя')
  return { root, outside }
}

describe('places: what an agent may read', () => {
  it('inside its folders only: relative to the first, `..` and other folders refused', async () => {
    const { root, outside } = project()
    expect(await pathInRoots('src/a.ts', [root])).toMatch(/a\.ts$/)
    await expect(pathInRoots('../secret/key.txt', [root])).rejects.toThrow('Нет доступа')
    await expect(pathInRoots(join(outside, 'key.txt'), [root])).rejects.toThrow('Нет доступа')
    await expect(pathInRoots('src/a.ts', [])).rejects.toThrow('нет папки')
  })
  it('a link inside pointing out is refused by its real path', async () => {
    const { root, outside } = project()
    try {
      symlinkSync(outside, join(root, 'link'), 'junction')
    } catch {
      return // (links not allowed here: nothing to check)
    }
    await expect(pathInRoots('link/key.txt', [root])).rejects.toThrow('Нет доступа')
  })
  it('isInside: the folder itself and below; a sibling with the same beginning — not', () => {
    expect(isInside('C:/p/proj', 'C:/p/proj')).toBe(true)
    expect(isInside('C:/p/proj/src/a.ts', 'C:/p/proj')).toBe(true)
    expect(isInside('C:/p/project2/a.ts', 'C:/p/proj')).toBe(false)
  })
})

describe('places: listing, reading, finding', () => {
  it('lists folders first, then files by name, with sizes', async () => {
    const { root } = project()
    const { entries, more } = await listPlace(root)
    expect(entries.map((e) => e.name)).toEqual(['node_modules', 'src', 'bin.dat', 'README.md'])
    expect(entries.find((e) => e.name === 'README.md')?.size).toBeGreaterThan(0)
    expect(more).toBe(0)
    expect(listingText(root, entries, 2)).toContain('src/')
  })
  it('reads a text; a binary one is said to be so', async () => {
    const { root } = project()
    expect(await readPlaceText(join(root, 'src', 'a.ts'))).toBe('export const a = 1\n')
    expect(await readPlaceText(join(root, 'bin.dat'))).toMatch(/Двоичный/)
    await expect(readPlaceText(join(root, 'src'))).rejects.toThrow('папка')
  })
  it('finds by a pattern, nearest first, not inside packages', async () => {
    const { root } = project()
    const { found } = await findInPlace(root, '*.ts')
    expect(found.map((f) => f.replace(/\\/g, '/'))).toEqual(['src/a.ts', 'src/b.ts'])
    expect((await findInPlace(root, 'readme')).found).toEqual(['README.md'])
  })
})

describe('places: their names and list', () => {
  it('a folder named by its last part; a drive kept as a drive', () => {
    expect(placeName('C:\\work\\proj\\')).toBe('proj')
    expect(cleanPlace('C:')).toBe('C:\\')
    expect(placeName('C:\\')).toBe('C:')
  })
  it('pinned first, once (case as Windows takes it)', () => {
    expect(withPlace(['C:\\a', 'C:\\b'], 'c:\\B', true)).toEqual(['c:\\B', 'C:\\a'])
    expect(withPlace(['C:\\a'], 'C:\\a', false)).toEqual([])
  })
  it('a pattern: wildcards, or a part of the name', () => {
    expect(nameMatcher('*.md')('README.md')).toBe(true)
    expect(nameMatcher('*.md')('a.mdx')).toBe(false)
    expect(nameMatcher('read')('README.md')).toBe(true)
    expect(nameMatcher('a?.ts')('ab.ts')).toBe(true)
  })
})
