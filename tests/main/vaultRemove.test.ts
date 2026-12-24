import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { testDir } from '../testTemp'

const bin = vi.hoisted(() => ({ dir: '', refuses: (_file: string): boolean => false }))
vi.mock('electron', () => ({
  clipboard: {},
  net: {},
  shell: {
    trashItem: async (file: string) => {
      if (bin.refuses(file)) throw new Error('refused')
      renameSync(file, join(bin.dir, basename(file)))
    },
  },
}))
const { Vault } = await import('../../src/main/vault')

const MINE = '.images/2026-10-19-aaaa1111.png'
const SHARED = '.images/2026-10-19-bbbb2222.png'
const AUDIO = '.audio/2026-10-19-cccc3333.webm'
/** A vault with a note of two pictures and a recording, one picture in another note too. */
function vault() {
  const v = new Vault(testDir('vault-'), { onChange: () => undefined, onMedia: () => undefined })
  for (const dir of ['.images', '.audio']) mkdirSync(join(v.root, dir))
  for (const f of [MINE, SHARED, AUDIO]) writeFileSync(join(v.root, f), 'x')
  v.write('a.md', `![[${MINE}]]\n![[${SHARED}]]\n![[${AUDIO}]]`)
  v.write('b.md', `![[${SHARED}]]`)
  return { v, here: (rel: string) => existsSync(join(v.root, rel)), inBin: (rel: string) => existsSync(join(bin.dir, basename(rel))) }
}

describe('a note deleted', () => {
  beforeEach(() => {
    bin.dir = testDir('bin-')
    bin.refuses = () => false
  })
  it('its pictures and recordings go to the recycle bin with it; one another note has stays', async () => {
    const { v, here, inBin } = vault()
    await v.remove('a.md')
    expect([inBin('a.md'), inBin(MINE), inBin(AUDIO)]).toEqual([true, true, true])
    expect([here(SHARED), inBin(SHARED)]).toEqual([true, false])
  })
  it('a picture shown at a width is the same picture: used in one note at a width, in another at its own', async () => {
    const { v, here, inBin } = vault()
    v.write('a.md', `![[${MINE}|300]]\n![[${SHARED}|300]]`)
    await v.remove('a.md')
    expect([inBin(MINE), here(SHARED)]).toEqual([true, true])
    v.write('c.md', `![[${SHARED}|120x80]]`)
    await v.remove('b.md')
    expect(here(SHARED)).toBe(true)
    await v.remove('c.md')
    expect(inBin(SHARED)).toBe(true)
  })
  it('the bin refuses a file: it stays on the disk, the rest go', async () => {
    const { v, here, inBin } = vault()
    bin.refuses = (f) => f.endsWith('.webm')
    await v.remove('a.md')
    expect([here(AUDIO), inBin(MINE)]).toEqual([true, true])
  })
})
