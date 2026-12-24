import { describe, expect, it } from 'vitest'
import type { ToolCtx } from '../../src/main/mcpTools'
import { workTools } from '../../src/main/tools/workTools'

/** jira_issue by a key: the task as Jira has it now, not as the last sync left it. */
const task = (status: string, over = {}) => ({ key: 'AB-1', summary: 'Поле', status, category: 'new' as const, project: { key: 'AB', name: 'П' }, type: 'История', mine: false, updated: 0, ...over })
const read = (issueNow: ToolCtx['issueNow']) =>
  workTools({ issueNow, issueComments: async () => ({ list: [], total: 0 }) } as unknown as ToolCtx).find((t) => t.name === 'jira_issue')!.run({ key: 'ab-1' })

describe('jira_issue', () => {
  it('Jira’s word now', async () => {
    const t = String(await read(async () => task('В работе')))
    expect(t).toContain('Статус: В работе')
    expect(t).not.toContain('синхронизации')
  })
  it('Jira does not answer: what the sync knew, and that it may be old', async () => {
    expect(String(await read(async () => task('Новая', { stale: true as const })))).toMatch(/Jira не ответила.*синхронизации[\s\S]*Статус: Новая/)
  })
  it('no such task, or neither knows it — said', async () => {
    expect(String(await read(async () => undefined))).toContain('не прочитать')
    expect(String(await read(async () => Promise.reject(new Error('Jira не подключена'))))).toContain('не прочитать')
  })
})
