import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { LINK_SOURCES, linkSourceFiles } from '../../src/notebook/linkSources/linkSources'
import { LINK_GUIDE } from '../../src/shared/notebook/links'

const DIR = join(__dirname, '../../src/notebook/linkSources')
/** The source modules as they lie on disk: a folder each. */
const folders = readdirSync(DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)

describe('a source of links to pick is a module: its folder, its source, its view', () => {
  it('every folder gives its `source` and has its view; the sources are the folders', () => {
    expect(folders.length).toBeGreaterThan(0)
    for (const f of folders) {
      expect(existsSync(join(DIR, f, 'source.ts')), `${f}: нет source.ts`).toBe(true)
      expect(existsSync(join(DIR, f, 'view.ts')), `${f}: нет view.ts`).toBe(true)
    }
    for (const [file, s] of linkSourceFiles()) expect(s, `${file}: нет export const source`).toBeTruthy()
    expect(LINK_SOURCES.map((s) => s.id).sort()).toEqual([...folders].sort())
  })
  it('each gives a kind of link the AI is told how to write, and has a title and icon', () => {
    for (const s of LINK_SOURCES) {
      expect(Object.hasOwn(LINK_GUIDE, s.link), `${s.id}: вид ссылки «${s.link}» не описан в LINK_GUIDE`).toBe(true)
      expect(s.title.trim(), s.id).not.toBe('')
      expect(s.icon.trim(), s.id).not.toBe('')
    }
  })
  it('come in their order, no two at one place', () => {
    const orders = LINK_SOURCES.map((s) => s.order)
    expect(orders).toEqual([...orders].sort((a, b) => a - b))
    expect(new Set(orders).size).toBe(orders.length)
  })
})
