import { describe, expect, it } from 'vitest'
import { moduleAreaTitles, qvarchTools, type ToolCtx } from '../../src/main/mcpTools'
import { TOOL_AREAS } from '../../src/shared/agent/toolPolicy'
import { mcpOutsideInstructions } from '../../src/shared/agent/spec/compile'
import { loadedText } from '../../src/shared/agent/toolFinder'
import { appAreaData } from '../../src/main/tools/areaData'
import { componentCatalog } from '../../src/notebook/blocks/catalog'

describe('the agent’s areas', () => {
  const tools = qvarchTools({} as ToolCtx)
  it('every area the agent is told of has tools in it (an area said but empty — the agent loads nothing)', () => {
    for (const area of TOOL_AREAS) {
      // (what an area is — its modules' words: no module, no area)
      expect(moduleAreaTitles()[area], area).toBeTruthy()
      expect(tools.filter((t) => t.areas?.includes(area)).map((t) => t.name), area).not.toHaveLength(0)
    }
  })
  it('each section’s work is in reach: HTTP, terminals, the API map, the release projects, taking tasks', () => {
    const names = new Set(tools.map((t) => t.name))
    for (const n of ['http_list', 'http_save', 'http_run', 'http_delete', 'term_list', 'term_read', 'term_run', 'term_close', 'term_preset_save', 'term_var_save', 'term_watch_save', 'ssh_session_save', 'api_map', 'release_projects', 'work_take', 'chat_read'])
      expect(names, n).toContain(n)
  })
  it('what the person does by hand the agent can too: blocks moved, shifted, deleted; own tasks changed; notes moved and deleted', () => {
    const names = new Set(tools.map((t) => t.name))
    for (const n of ['work_block_add', 'work_block_edit', 'work_block_delete', 'work_shift', 'task_add', 'task_edit', 'note_move', 'note_delete']) expect(names, n).toContain(n)
  })
  it('the notebook’s area: the schedules of notes are in it; its components are said wherever its rules are', () => {
    for (const n of ['cron_list', 'cron_create']) expect(tools.find((t) => t.name === n)?.areas, n).toEqual(['notebook'])
    const data = appAreaData(tools)
    for (const c of componentCatalog()) {
      expect(data.components).toContain(`${c.kind} — ${c.title}`)
      expect(data.areas?.notebook).toContain(c.kind)
    }
    // (what each area has — the very tools there are: one added or gone is said so without a word changed by hand)
    for (const t of tools) for (const a of t.areas ?? ['notebook']) expect(data.areas?.[a], t.name).toContain(t.name)
    const nb = tools.filter((t) => t.areas?.includes('notebook')).slice(0, 1)
    expect(loadedText(nb, [], data)).toMatch(/<r id="nb\.components">[\s\S]*<components>\n[\s\S]*\bsql — /)
    expect(loadedText(tools.filter((t) => t.name === 'http_run'), [], data)).not.toContain('<components>')
    expect(mcpOutsideInstructions(['notebook'], data)).toContain('<components>')
  })
  it('a command in a terminal and a changing request wait for the person’s yes', async () => {
    const byName = new Map(tools.map((t) => [t.name, t]))
    expect(byName.get('term_run')?.risk).toBe('risky')
    expect(typeof byName.get('http_run')?.risk).toBe('function')
    for (const n of ['note_delete', 'http_delete']) expect(byName.get(n)?.risk, n).toBe('risky')
  })
})
