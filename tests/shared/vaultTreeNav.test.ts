import { describe, expect, it } from 'vitest'
import { foldersOf, treeNav, type NavRow } from '../../src/shared/vaultTreeNav'

// a/ (open) → a/x.md, a/b/ (closed); c.md
const rows: NavRow[] = [
  { path: 'a', dir: true, depth: 0, open: true },
  { path: 'a/x.md', dir: false, depth: 1, open: false },
  { path: 'a/b', dir: true, depth: 1, open: false },
  { path: 'c.md', dir: false, depth: 0, open: false },
]

describe('the tree walked by the keys', () => {
  it('↓ / ↑ go row by row, stop at the ends; nothing chosen — ↓ the first, ↑ the last', () => {
    expect(treeNav(rows, undefined, 'ArrowDown')).toEqual({ focus: 'a' })
    expect(treeNav(rows, undefined, 'ArrowUp')).toEqual({ focus: 'c.md' })
    expect(treeNav(rows, 'a/x.md', 'ArrowDown')).toEqual({ focus: 'a/b' })
    expect(treeNav(rows, 'c.md', 'ArrowDown')).toEqual({ focus: 'c.md' })
    expect(treeNav(rows, 'a', 'ArrowUp')).toEqual({ focus: 'a' })
    expect(treeNav(rows, 'a/b', 'Home')).toEqual({ focus: 'a' })
    expect(treeNav(rows, 'a', 'End')).toEqual({ focus: 'c.md' })
  })
  it('→ unfolds a folded folder, goes into an unfolded one; a file — nothing', () => {
    expect(treeNav(rows, 'a/b', 'ArrowRight')).toEqual({ unfold: 'a/b' })
    expect(treeNav(rows, 'a', 'ArrowRight')).toEqual({ focus: 'a/x.md' })
    expect(treeNav(rows, 'c.md', 'ArrowRight')).toBeUndefined()
  })
  it('← folds an unfolded folder, else goes up to the folder it is in; at the top — nothing', () => {
    expect(treeNav(rows, 'a', 'ArrowLeft')).toEqual({ fold: 'a' })
    expect(treeNav(rows, 'a/b', 'ArrowLeft')).toEqual({ focus: 'a' })
    expect(treeNav(rows, 'a/x.md', 'ArrowLeft')).toEqual({ focus: 'a' })
    expect(treeNav(rows, 'c.md', 'ArrowLeft')).toBeUndefined()
  })
  it('Enter opens a note, folds / unfolds a folder; nothing chosen — nothing', () => {
    expect(treeNav(rows, 'c.md', 'Enter')).toEqual({ activate: 'c.md' })
    expect(treeNav(rows, 'a', 'Enter')).toEqual({ fold: 'a' })
    expect(treeNav(rows, 'a/b', 'Enter')).toEqual({ unfold: 'a/b' })
    expect(treeNav(rows, undefined, 'Enter')).toBeUndefined()
  })
  it('an empty tree — nothing', () => {
    expect(treeNav([], undefined, 'ArrowDown')).toBeUndefined()
  })
  it('the folders a path is in, outermost first', () => {
    expect(foldersOf('a/b/c.md')).toEqual(['a', 'a/b'])
    expect(foldersOf('c.md')).toEqual([])
  })
})
