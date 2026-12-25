import { describe, expect, it } from 'vitest'
import { freedText, HEAVY_PAGE_KB, settledMemory, stillHeavy } from '../../src/shared/browser/pageMemory'

const MB = 1024
describe('freedText', () => {
  it('says how much went; nothing or grown — that there was nothing to free', () => {
    expect(freedText({ before: 1460 * MB, after: 36 * MB })).toBe('−1,4 ГБ')
    expect(freedText({ before: 300 * MB, after: 220 * MB })).toBe('−80 МБ')
    expect(freedText({ before: 300 * MB, after: 300 * MB - 10 })).toBe('лишнего нет')
    expect(freedText({ before: 300 * MB, after: 310 * MB })).toBe('лишнего нет')
  })
})
describe('stillHeavy', () => {
  it('a new process is offered only to a page heavy after the cleaning', () => {
    expect(stillHeavy({ before: 2 * HEAVY_PAGE_KB, after: HEAVY_PAGE_KB })).toBe(true)
    expect(stillHeavy({ before: 2 * HEAVY_PAGE_KB, after: HEAVY_PAGE_KB - 1 })).toBe(false)
  })
})
describe('settledMemory', () => {
  const reading = (list: Array<number | undefined>) => () => (list.length > 1 ? list.shift() : list[0])
  const pause = () => Promise.resolve()
  it('waits till it stops falling', async () => expect(await settledMemory(reading([900 * MB, 400 * MB, 100 * MB, 100 * MB]), pause)).toBe(100 * MB))
  it('a page growing again — the least seen', async () => expect(await settledMemory(reading([100 * MB, 140 * MB]), pause)).toBe(100 * MB))
  it('the page gone meanwhile — the last known', async () => expect(await settledMemory(reading([100 * MB, undefined]), pause)).toBe(100 * MB))
  it('falling without an end — the tries run out', async () => {
    let kb = 10_000 * MB
    expect(await settledMemory(() => (kb -= 10 * MB), pause, 3)).toBe(9_960 * MB)
  })
})
