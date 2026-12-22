import { describe, expect, it } from 'vitest'
import { qvarchGuide } from '../../src/main/tools/runGuide'
import { componentsGuide } from '../../src/notebook/blocks/catalog'
import { generalRules } from '../../src/shared/agent/spec/compile'
import { moduleRules } from '../../src/main/mcpTools'

/** Every rule: the general ones and the areas' (of the tool modules). */
const EVERY = [...generalRules(), ...moduleRules()]
import { everyTool } from './everyTool'

const tools = everyTool()
const names = new Set(tools.map((t) => t.name))
/** A word shaped as a tool of ours: its first part is a first part of some tool's name (note_…, page_…, db_…). */
const prefixes = new Set([...names].map((n) => n.split('_')[0]))
const toolWordsIn = (text: string) => [...new Set(text.match(/\b[a-z]+(?:_[a-z]+)+\b/g) ?? [])].filter((w) => prefixes.has(w.split('_')[0]))

describe('the tools an agent is told of exist', () => {
  it('the set is whole: a turn’s own, the chat’s, the folders’ and the harness’s tools are in it', () => {
    for (const n of ['doc_read', 'link_read', 'tools_find', 'chat_doc', 'chat_fork', 'fs_find', 'harness_plan', 'harness_guides_read', 'note_run']) expect(names, n).toContain(n)
  })
  it('every tool named in a rule, a description, a parameter or a guide is a real one (renamed or gone — said here)', () => {
    const texts: [string, string][] = [
      ...EVERY.map((r): [string, string] => [`rule ${r.id}`, r.text]),
      ...tools.map((t): [string, string] => [t.name, `${t.description} ${JSON.stringify(t.inputSchema)}`]),
      ['qvarch_guide', qvarchGuide()],
      ['note_components', componentsGuide()],
    ]
    for (const [where, text] of texts) for (const w of toolWordsIn(text)) expect(names, `${where}: ${w}`).toContain(w)
  })
  it('the check sees the names it is there for (not passing for finding none)', () => {
    expect(toolWordsIn(EVERY.map((r) => r.text).join(' ')).length).toBeGreaterThan(20)
  })
})
