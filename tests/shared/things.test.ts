import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { splitThingId, thingId } from '../../src/shared/things/thing'
import { THING_KINDS, thingKind, thingKindFiles } from '../../src/shared/things/things'

const DIR = join(__dirname, '../../src/shared/things')

describe('the kinds of things the app-wide search knows', () => {
  it('every folder is a kind (its `thing`), none listed by hand', () => {
    const folders = readdirSync(DIR).filter((n) => statSync(join(DIR, n)).isDirectory())
    for (const [file, kind] of thingKindFiles()) expect(kind, `${file}: no \`thing\``).toBeTruthy()
    expect(THING_KINDS.map((k) => k.id).sort()).toEqual(folders.sort())
  })
  it('each says what it is; the orders apart', () => {
    for (const k of THING_KINDS) {
      expect(k.title.length, k.id).toBeGreaterThan(0)
      expect(k.many.length, k.id).toBeGreaterThan(0)
      expect(k.icon.length, k.id).toBeGreaterThan(0)
      expect(k.about.length, k.id).toBeGreaterThan(10)
      // (it lives somewhere: held to that, the search gives such things)
      expect(k.home, k.id).toMatch(/^\w+:\w+$/)
    }
    expect(new Set(THING_KINDS.map((k) => k.order)).size).toBe(THING_KINDS.length)
  })
  it('a kind there is not — an error', () => {
    expect(() => thingKind('нет')).toThrow()
  })
  it('an id is its kind and its key, whatever the key has', () => {
    expect(splitThingId('entry:2026-01-02/a1')).toEqual({ kind: 'entry', key: '2026-01-02/a1' })
    expect(splitThingId(thingId('note', 'Папка/а:б.md'))).toEqual({ kind: 'note', key: 'Папка/а:б.md' })
  })
  it('the node a thing is: the one the notes’ links lead to', () => {
    const node = (id: string) => {
      const { kind, key } = splitThingId(id)
      return thingKind(kind).node(key)
    }
    expect(node('task:ABC-12')).toEqual({ kind: 'jira', name: 'ABC-12' })
    expect(node('entry:2026-01-02/a1')).toEqual({ kind: 'event', name: 'a1' })
    expect(node('http:r1')).toEqual({ kind: 'http', name: 'r1' })
    expect(node('chat:c1')).toEqual({ kind: 'chat', name: 'c1' })
    expect(node('note:Работа/Экспорт.md')).toEqual({ kind: 'note', name: 'работа/экспорт' })
  })
})
