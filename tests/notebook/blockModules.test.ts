import { describe, expect, it } from 'vitest'
import { readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ALL_BLOCK_SPECS } from '../../src/notebook/blocks/specs'
import { sampleOf } from '../../src/notebook/blocks/catalog'

const BLOCKS = join(__dirname, '../../src/notebook/blocks')
/** The block modules as they lie on disk: a folder each. */
const folders = readdirSync(BLOCKS, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)

describe('a block is a module: its folder, its spec, what it tells the AI', () => {
  it('every block folder has its entry (spec.ts), and the entry is in the registry — none forgotten, none left behind', async () => {
    const registered = new Set<unknown>(ALL_BLOCK_SPECS)
    for (const f of folders) {
      const entry = join(BLOCKS, f, 'spec.ts')
      expect(existsSync(entry), `${f}: нет spec.ts`).toBe(true)
      const specs = Object.values(await import(pathToFileURL(entry).href)).filter((v) => typeof v === 'object' && v && 'kind' in v)
      expect(specs.length, `${f}: spec.ts без блока`).toBeGreaterThan(0)
      for (const s of specs) expect(registered.has(s), `${f}: блок не в реестре BLOCK_SPECS`).toBe(true)
    }
    expect(folders.length).toBe(ALL_BLOCK_SPECS.length)
  })
  it('what each tells the AI holds: a sample — there is one; none — a reason given', () => {
    for (const s of ALL_BLOCK_SPECS) {
      if ('sample' in s.ai) expect(sampleOf(s), `${s.kind}: sample без команды «@»`).toBeTruthy()
      if ('none' in s.ai) expect(s.ai.none.trim(), s.kind).not.toBe('')
      if ('guide' in s.ai) expect(s.ai.guide.trim(), s.kind).not.toBe('')
    }
  })
})
