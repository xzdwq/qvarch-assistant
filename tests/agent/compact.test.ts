import { describe, expect, it } from 'vitest'
import { COMPACT_KEEP_RECENT, compactSplit, keepRecentSummaries, summaryPrompt } from '../../src/shared/agent/compact'
import { buildPack, type PackMessage } from '../../src/shared/agent/contextPack'

const msgs = (n: number, size = 10): PackMessage[] => Array.from({ length: n }, (_, i) => ({ name: i % 2 ? 'ИИ' : 'Я', text: `${i}:`.padEnd(size, 'x'), seq: i + 1 }))

describe('compactSplit', () => {
  it('a short history — nothing to do', () => {
    expect(compactSplit(msgs(30), 29, 100_000)).toBeUndefined()
  })
  it('a long one: the question and the last 12 kept, the older ones summarized', () => {
    const m = msgs(60, 2000)
    const s = compactSplit(m, 59, 50_000)!
    expect(COMPACT_KEEP_RECENT).toBe(12)
    expect(s.keep).toEqual(m.slice(59 - 12))
    expect(s.summarize).toEqual(m.slice(0, 59 - 12))
  })
  it('already summarized ones are not summarized again; nothing new — none', () => {
    const m = msgs(60, 2000)
    const s = compactSplit(m, 59, 50_000, 30)!
    expect(s.summarize[0].seq).toBe(31)
    expect(s.keep.at(-1)).toEqual(m[59])
    expect(compactSplit(m, 59, 50_000, 47)).toBeUndefined()
  })
  it('long latest messages over a small budget: not a model call each turn for the one that slid out', () => {
    const m = msgs(40, 2000)
    // (all but one of the older ones summed up already)
    const upto = 39 - COMPACT_KEEP_RECENT - 1
    expect(compactSplit(m, 39, 20_000, upto)).toBeUndefined()
    expect(compactSplit(m, 39, 20_000, upto - 10)?.summarize).toHaveLength(11)
  })
  it('messages after the question are not counted nor kept', () => {
    const m = msgs(60, 2000)
    const s = compactSplit(m, 40, 50_000)!
    expect(s.keep.at(-1)).toEqual(m[40])
  })
})

describe('summaryPrompt', () => {
  it('the 7 headings, the earlier summary and the part to fold', () => {
    const p = summaryPrompt('прежняя сводка', [{ name: 'Я', text: 'сделай расширение', attach: 'шаги: ext_put {sites:[a.com]}' }])
    for (const h of ['Цель', 'Ограничения', 'Сделано', 'В работе', 'Решения', 'Дальше', 'Затронутые документы и ссылки']) expect(p).toContain(h)
    expect(p).toContain('прежняя сводка')
    expect(p).toContain('Я: сделай расширение')
    expect(p).toContain('ext_put {sites:[a.com]}')
  })
})

describe('buildPack with a summary', () => {
  it('the summary opens the discussion, the messages after it follow', () => {
    const p = buildPack({ agentName: 'ИИ', owner: 'Я', instructions: '', links: [], folder: [], messages: msgs(3), question: 2, budget: 50_000, access: 'none', summary: '## Цель\nпроверить' })
    const talk = p.prompt.slice(p.prompt.indexOf('<discussion>'))
    expect(talk).toMatch(/^<discussion>\n<summary>\n## Цель/)
    expect(talk.indexOf('## Цель')).toBeGreaterThan(0)
    expect(talk.indexOf('## Цель')).toBeLessThan(talk.indexOf('0:'))
  })
})

describe('keepRecentSummaries', () => {
  it('within the limit — the same object; past it — the latest written stay, ones without a time go first', () => {
    const all = { a: { at: 3 }, b: {}, c: { at: 1 }, d: { at: 5 } }
    expect(keepRecentSummaries(all, 4)).toBe(all)
    expect(Object.keys(keepRecentSummaries(all, 2)).sort()).toEqual(['a', 'd'])
    expect(Object.keys(keepRecentSummaries(all, 3)).sort()).toEqual(['a', 'c', 'd'])
  })
})
