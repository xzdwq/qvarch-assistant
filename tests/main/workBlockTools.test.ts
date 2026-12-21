import { describe, expect, it } from 'vitest'
import { workBlockTools } from '../../src/main/tools/workBlockTools'
import type { ToolCtx } from '../../src/main/mcpTools'
import type { DayData, Entry } from '../../src/shared/types'

const DAY = '2026-12-21'
const D = new Date(2026, 11, 21).getTime()
const at = (h: number) => D + h * 3_600_000
const block = (id: string, from: number, to: number, more: Partial<Entry> = {}): Entry => ({ id, start: at(from), end: at(to), kind: 'task', label: id, source: 'manual', ...more })

/** The tools on a day held in memory (saves put the block, deletes drop it). */
function setup(entries: Entry[]) {
  const d = { entries } as DayData
  let n = 0
  const ctx = {
    day: () => d,
    kinds: () => [{ id: 'task', label: 'Задача' }],
    tasks: () => [],
    issue: () => undefined,
    saveEntry: (_day: string, e: Omit<Entry, 'id'> & { id?: string }) => {
      const saved = { ...e, id: e.id ?? `new${++n}` } as Entry
      d.entries = [...d.entries.filter((x) => x.id !== saved.id), saved]
      return saved
    },
    deleteEntry: (_day: string, id: string) => void (d.entries = d.entries.filter((x) => x.id !== id)),
    putEntries: (_day: string, list: Entry[]) => void (d.entries = [...d.entries.filter((x) => !list.some((m) => m.id === x.id)), ...list]),
  } as unknown as ToolCtx
  const tools = new Map(workBlockTools(ctx).map((t) => [t.name, t]))
  const call = (name: string, a: Record<string, unknown>) => tools.get(name)!.run({ day: DAY, ...a }) as Promise<string>
  return { d, tools, call }
}

describe('the timeline in the agent’s hands', () => {
  it('a block onto a parallel lane: free there — placed whole on it; taken — refused with what is in the way', async () => {
    const { d, call } = setup([block('main', 9, 12)])
    await call('work_block_add', { start: '10:00', end: '11:00', kind: 'task', label: 'x', lane: 1 })
    expect(d.entries.find((e) => e.label === 'x')).toMatchObject({ start: at(10), end: at(11), lane: 1 })
    await expect(call('work_block_add', { start: '10:30', end: '11:30', kind: 'task', label: 'y', lane: 1 })).rejects.toThrow('«x»')
  })
  it('without a lane — the main lane’s free time only (a parallel block is no obstacle)', async () => {
    const { d, call } = setup([block('p', 9, 12, { lane: 1 })])
    await call('work_block_add', { start: '09:00', end: '10:00', kind: 'task', label: 'x' })
    expect(d.entries.find((e) => e.label === 'x')).toMatchObject({ start: at(9), end: at(10), lane: 0 })
  })
  it('the person’s block is changed too: moved to a free lane', async () => {
    const { d, call } = setup([block('mine', 9, 10), block('other', 10, 11)])
    await call('work_block_edit', { id: 'mine', start: '10:00', end: '11:00', lane: 1 })
    expect(d.entries.find((e) => e.id === 'mine')).toMatchObject({ start: at(10), end: at(11), lane: 1 })
    await expect(call('work_block_edit', { id: 'mine', lane: 0 })).rejects.toThrow('«other»')
  })
  it('«put it at 10 and push the rest»: a shift then a block', async () => {
    const { d, call } = setup([block('a', 10, 11), block('b', 11, 12)])
    await call('work_shift', { from: '10:00', minutes: 60 })
    await call('work_block_add', { start: '10:00', end: '11:00', kind: 'task', label: 'new' })
    expect(Object.fromEntries(d.entries.map((e) => [e.label, (e.start - D) / 3_600_000]))).toEqual({ a: 11, b: 12, new: 10 })
  })
  it('deleting: an AI draft at once, the person’s block after a yes, an Outlook meeting never', async () => {
    const { d, tools, call } = setup([block('draft', 9, 10, { source: 'ai', aiDraft: true }), block('mine', 10, 11), block('m', 11, 12, { outlook: { id: 'o', sig: 's' } })])
    const risk = tools.get('work_block_delete')!.risk as (a: Record<string, unknown>) => string
    expect(risk({ day: DAY, ids: ['draft'] })).toBe('write')
    expect(risk({ day: DAY, ids: ['draft', 'mine'] })).toBe('risky')
    await expect(call('work_block_delete', { ids: ['mine', 'm'] })).rejects.toThrow('Outlook')
    expect(d.entries).toHaveLength(3)
    await call('work_block_delete', { ids: ['draft', 'mine'] })
    expect(d.entries.map((e) => e.id)).toEqual(['m'])
  })
})
