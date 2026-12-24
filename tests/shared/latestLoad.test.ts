import { describe, expect, it } from 'vitest'
import { latestLoad } from '../../src/shared/latestLoad'

/** A loader whose answers come when told, in the order asked. */
function bench() {
  const s = { key: 'a', shown: [] as string[], asked: [] as string[] }
  const waiting: Array<{ ok: (v: string) => void; fail: (e: Error) => void }> = []
  const load = latestLoad<string, string>({
    key: () => s.key,
    read: (k) => (s.asked.push(k), new Promise((ok, fail) => waiting.push({ ok, fail }))),
    take: (v) => s.shown.push(v),
  })
  const tick = () => new Promise((r) => setTimeout(r))
  return { s, load, answer: (v: string) => (waiting.shift()!.ok(v), tick()), fail: () => (waiting.shift()!.fail(new Error('x')), tick()) }
}

describe('a load whose key may change', () => {
  it('the key changed meanwhile: the old answer dropped, the new key read', async () => {
    const { s, load, answer } = bench()
    const done = load()
    s.key = 'b'
    void load()
    await answer('of a')
    expect(s.shown).toEqual([])
    await answer('of b')
    await done
    expect(s.shown).toEqual(['of b'])
    expect(s.asked).toEqual(['a', 'b'])
  })
  it('asked again meanwhile (many times): read once more, the promise waits for it', async () => {
    const { s, load, answer } = bench()
    void load()
    void load()
    const done = load()
    await answer('1')
    await answer('2')
    await done
    expect(s.shown).toEqual(['1', '2'])
    expect(s.asked).toHaveLength(2)
  })
  it('a failure: told, and the next load works; of a key gone — not told', async () => {
    const { s, load, answer, fail } = bench()
    const bad = expect(load()).rejects.toThrow('x')
    await fail()
    await bad
    const done = load()
    s.key = 'b'
    await fail()
    await answer('of b')
    await done
    expect(s.shown).toEqual(['of b'])
  })
})
