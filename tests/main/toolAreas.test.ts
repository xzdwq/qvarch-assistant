import { describe, expect, it } from 'vitest'
import { qvarchTools, type ToolCtx } from '../../src/main/mcpTools'
import { AREA_BRIEF, TOOL_AREAS } from '../../src/shared/agent/toolPolicy'

describe('the agent’s areas', () => {
  const tools = qvarchTools({} as ToolCtx)
  it('every area the agent is told of has tools in it (an area said but empty — the agent loads nothing)', () => {
    for (const area of TOOL_AREAS) {
      expect(AREA_BRIEF[area]).toBeTruthy()
      expect(tools.filter((t) => t.areas?.includes(area)).map((t) => t.name), area).not.toHaveLength(0)
    }
  })
  it('each section’s work is in reach: HTTP, terminals, the API map, the release projects, taking tasks', () => {
    const names = new Set(tools.map((t) => t.name))
    for (const n of ['http_list', 'http_save', 'http_run', 'http_delete', 'term_list', 'term_read', 'term_run', 'term_close', 'api_map', 'release_projects', 'work_take', 'chat_read'])
      expect(names, n).toContain(n)
  })
  it('what the person does by hand the agent can too: blocks moved, shifted, deleted; own tasks changed; notes moved and deleted', () => {
    const names = new Set(tools.map((t) => t.name))
    for (const n of ['work_block_add', 'work_block_edit', 'work_block_delete', 'work_shift', 'task_add', 'task_edit', 'note_move', 'note_delete']) expect(names, n).toContain(n)
  })
  it('a command in a terminal and a changing request wait for the person’s yes', async () => {
    const byName = new Map(tools.map((t) => [t.name, t]))
    expect(byName.get('term_run')?.risk).toBe('risky')
    expect(typeof byName.get('http_run')?.risk).toBe('function')
    for (const n of ['note_delete', 'http_delete']) expect(byName.get(n)?.risk, n).toBe('risky')
  })
})
