import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FileUnreadable, readJsonFile, readJsonOrThrow, writeJsonAtomic } from '../../src/main/fsAtomic'
import { testDir } from '../testTemp'

/** How many of the next calls are refused, as by a program holding the file. */
const refuse = { read: 0, rename: 0 }
const held = () => Object.assign(new Error('EBUSY: held'), { code: 'EBUSY' })
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>()
  return {
    ...fs,
    readFileSync: (...a: Parameters<typeof fs.readFileSync>) => {
      if (refuse.read-- > 0) throw held()
      return fs.readFileSync(...a)
    },
    renameSync: (...a: Parameters<typeof fs.renameSync>) => {
      if (refuse.rename-- > 0) throw held()
      return fs.renameSync(...a)
    },
  }
})

describe("the app's own files", () => {
  let dir: string
  let file: string
  beforeEach(() => {
    dir = testDir('fs-')
    file = join(dir, 'settings.json')
    refuse.read = refuse.rename = 0
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })
  const others = () => readdirSync(dir).filter((f) => f !== 'settings.json')

  it('no file yet — undefined, both ways', () => {
    expect(readJsonFile(file)).toBeUndefined()
    expect(readJsonOrThrow(file)).toBeUndefined()
  })

  it('held for a moment: read and written all the same', () => {
    writeFileSync(file, '{"a":1}')
    refuse.read = 2
    expect(readJsonFile(file)).toEqual({ a: 1 })
    refuse.rename = 2
    writeJsonAtomic(file, { a: 2 })
    expect(readJsonFile(file)).toEqual({ a: 2 })
    expect(others()).toEqual([])
  })

  it('held for long: told, never taken for "no file"; the defaults written later do not destroy it', () => {
    writeFileSync(file, '{"mine":1}')
    refuse.read = 100
    expect(() => readJsonOrThrow(file)).toThrow(FileUnreadable)
    expect(readJsonFile(file)).toBeUndefined()
    refuse.read = 0
    // it cannot be set aside either — the write is refused, the file stays
    refuse.rename = 100
    expect(() => writeJsonAtomic(file, {})).toThrow()
    refuse.rename = 0
    expect(readFileSync(file, 'utf8')).toBe('{"mine":1}')
    writeJsonAtomic(file, {})
    const kept = others().filter((f) => f.includes('.unread-'))
    expect(kept).toHaveLength(1)
    expect(readFileSync(join(dir, kept[0]), 'utf8')).toBe('{"mine":1}')
    // from then on written as any other
    writeJsonAtomic(file, { b: 1 })
    expect(others().filter((f) => f.includes('.unread-'))).toHaveLength(1)
    expect(readJsonFile(file)).toEqual({ b: 1 })
  })

  it('read again in time: written over as usual', () => {
    writeFileSync(file, '{"mine":1}')
    refuse.read = 4
    expect(readJsonFile(file)).toBeUndefined()
    expect(readJsonFile(file)).toEqual({ mine: 1 })
    writeJsonAtomic(file, { mine: 2 })
    expect(others()).toEqual([])
  })

  it('broken — set aside; something that is not a file — unreadable', () => {
    writeFileSync(file, '{"a":')
    expect(readJsonFile(file)).toBeUndefined()
    expect(others().filter((f) => f.includes('.bad-'))).toHaveLength(1)
    mkdirSync(file)
    expect(() => readJsonOrThrow(file)).toThrow(FileUnreadable)
  })
})
