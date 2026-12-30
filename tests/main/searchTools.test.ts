import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { turnTools } from '../../src/main/agent/turnTools'
import { ownFind } from '../../src/main/agent/ownFind'
import { qvarchTools, type ToolCtx } from '../../src/main/mcpTools'
import { AppGraph } from '../../src/main/things/appGraph'
import { VaultGraph } from '../../src/main/vault/vaultGraph'
import type { AgentProfile } from '../../src/shared/agent/profiles'
import type { TurnRequest } from '../../src/shared/agent/turn'
import type { FindAsk, FindResult } from '../../src/shared/things/thing'
import { testDir } from '../testTemp'

const toolOf = (find: ToolCtx['find']) => qvarchTools({ find } as ToolCtx).find((t) => t.name === 'app_find')!

describe('app_do', () => {
  const tool = (more: Partial<ToolCtx> = {}) => {
    const ui = vi.fn(async (..._a: unknown[]) => 'Сделано')
    return { ui, t: qvarchTools({ ui, ...more } as unknown as ToolCtx).find((x) => x.name === 'app_do')! }
  }
  const open = { do: 'browser.open', with: { url: 'example.com' } }
  it('a plan is checked whole, then given to the window with its values read', async () => {
    const { t, ui } = tool()
    expect(await t.run({ plan: [open, { do: 'action:check.watch', with: { tab: { from: 0 } } }] })).toBe('Сделано')
    expect(ui).toHaveBeenCalledWith('do', { plan: [{ do: 'browser.open', with: { url: 'https://example.com' } }, { do: 'check.watch', with: { tab: { from: 0 } } }] })
  })
  it('what is wrong is said before anything is done', async () => {
    const { t, ui } = tool()
    await expect(t.run({ plan: [open, { do: 'work.newTask' }] })).rejects.toThrow('не хватает «title»')
    await expect(t.run({ plan: [{ do: 'terminal.newShell' }] })).rejects.toThrow('только для человека')
    await expect(t.run({})).rejects.toThrow('список шагов')
    expect(ui).not.toHaveBeenCalled()
  })
  it('its risk — the plan’s; always at hand', async () => {
    const { t } = tool()
    expect(t).toMatchObject({ access: 'run', atHand: true })
    expect((t.risk as (a: object) => string)({ plan: [open] })).toBe('write')
    expect((t.risk as (a: object) => string)({ plan: 'нет' })).toBe('read')
  })
})

describe('app_find', () => {
  it('asks as it was asked; the answer in words', async () => {
    const asked: FindAsk[] = []
    const t = toolOf((a) => (asked.push(a), { groups: [{ kind: 'chat', hits: [{ id: 'chat:r', kind: 'chat', title: 'Общий' }], more: 0 }] } satisfies FindResult))
    expect(await t.run({ query: ' общий ', within: ['kind:chat', 5, ' '], limit: 3 })).toBe('Чаты:\n- chat:r · Общий')
    expect(asked).toEqual([{ query: 'общий', within: ['kind:chat'], limit: 3 }])
    expect(await t.run({ within: 'kind:chat' })).toContain('chat:r')
    expect(asked[1]).toEqual({ query: '', within: ['kind:chat'] })
    await expect(t.run({ query: ' ' })).rejects.toThrow('Нужен query или within')
  })
  it('reads only and is always at hand', () => {
    const t = toolOf(() => ({ groups: [] }))
    expect(t).toMatchObject({ access: 'run', risk: 'read', atHand: true, areas: ['core'] })
  })
  it('the owner’s own turn has it; another person’s has not', () => {
    const names = (caller: string) => {
      const req = { room: 'r', agent: 'a', caller, surface: 'app', links: [] } as unknown as TurnRequest
      return turnTools({ req, turnDoc: {}, profile: {} as AgentProfile, base: qvarchTools({} as ToolCtx), tree: () => [], kb: () => [], graph: () => new Map(), related: () => [], mkdir: () => '', ui: vi.fn() }).map((t) => t.name)
    }
    expect(names('owner')).toContain('app_find')
    expect(names('other')).not.toContain('app_find')
  })

  /** A notebook with a task and two notes, one with a hidden value. */
  function app() {
    const data = testDir('find-tool-')
    const files = ['Работа/План.md', 'Личное/План.md']
    const texts = ['план [ABC-12](qvarch://jira/ABC-12)\n```sql hide\nselect * from secret_table\n```', 'личный план']
    const notes = new VaultGraph(data, { abs: (rel) => join(data, 'vault', rel), files: () => files })
    files.forEach((f, i) => {
      mkdirSync(join(data, 'vault', f.split('/')[0]), { recursive: true })
      writeFileSync(join(data, 'vault', f), texts[i])
      notes.touched(f)
    })
    notes.things.putBatch('task', 'own', [{ id: 'task:ABC-12', title: 'ABC-12 План работ', words: '', at: 0, edges: [] }])
    const graph = new AppGraph({ index: () => notes.indexed(), files: () => files, flush: () => undefined })
    return { find: (a: FindAsk) => graph.find(a), close: () => notes.close() }
  }
  it('an agent held to folders finds only their notes; one with none — everything', async () => {
    const a = app()
    try {
      const held = await toolOf(ownFind(a.find, { folders: ['Работа'] })).run({ query: 'план' })
      expect(held).toContain('note:Работа/План.md')
      expect(held).not.toMatch(/task:|Личное/)
      const all = await toolOf(ownFind(a.find, { folders: [] })).run({ query: 'план' })
      expect(all).toMatch(/task:ABC-12[\s\S]*Личное/)
    } finally {
      a.close()
    }
  })
  it('what a note hides is in no answer', async () => {
    const a = app()
    try {
      const t = toolOf(a.find)
      expect(await t.run({ query: 'secret_table' })).toBe('Ничего не найдено — попробуй другие слова')
      expect(await t.run({ within: ['table:secret_table'] })).toBe('Ничего не найдено — попробуй другие слова')
      expect(await t.run({ query: 'план', limit: 20 })).not.toContain('secret_table')
    } finally {
      a.close()
    }
  })
})
