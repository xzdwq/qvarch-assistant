import { describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CLAUDE_CODE_RULES, keptRules, placeRulesText, RULES_MAX, rulesToRead } from '../../src/shared/agent/placeRules'
import { readPlaceRules } from '../../src/main/agent/placeRules'
import { buildPack } from '../../src/shared/agent/contextPack'

describe('agent: a project’s rules for AI agents', () => {
  it('an AI is not given again what it reads by itself (Claude Code — its CLAUDE.md)', () => {
    const wanted = rulesToRead(CLAUDE_CODE_RULES)
    expect(wanted).toContain('AGENTS.md')
    expect(wanted).not.toContain('CLAUDE.md')
    expect(rulesToRead([])).toContain('CLAUDE.md')
  })
  it('the same text twice in a folder — once; a file of imports only — left out; a long one cut', () => {
    const kept = keptRules([
      { place: 'C:\\p', file: 'AGENTS.md', text: 'Пиши тесты.' },
      { place: 'C:\\p', file: 'CLAUDE.md', text: 'Пиши тесты.\r\n' },
      { place: 'C:\\q', file: 'CLAUDE.md', text: '@AGENTS.md\n\n@docs/style.md' },
      { place: 'C:\\q', file: 'GEMINI.md', text: 'x'.repeat(RULES_MAX.file + 5) },
    ])
    expect(kept.map((r) => `${r.place}|${r.file}`)).toEqual(['C:\\p|AGENTS.md', 'C:\\q|GEMINI.md'])
    expect(kept[1].text.length).toBe(RULES_MAX.file)
    expect(kept[1].full).toBe(RULES_MAX.file + 5)
  })
  it('all of them together stay within the total', () => {
    const big = (file: string, place: string) => ({ place, file, text: 'y'.repeat(RULES_MAX.file) })
    const kept = keptRules([big('AGENTS.md', 'a'), big('AGENTS.md', 'b'), big('AGENTS.md', 'c'), big('AGENTS.md', 'd')])
    expect(kept.reduce((s, r) => s + r.text.length, 0)).toBe(RULES_MAX.total)
  })
  it('told as the project’s rules: each file by its full path, the topic folders named', () => {
    const text = placeRulesText({ files: [{ place: 'C:\\p', file: '.github/copilot-instructions.md', text: 'Без any.' }], dirs: [{ place: 'C:\\p', dir: '.claude/rules', files: ['ui.md'] }] }, true)
    expect(text).toContain('### C:\\p\\.github\\copilot-instructions.md\nБез any.')
    expect(text).toContain('C:\\p\\.claude\\rules: ui.md')
    expect(placeRulesText({ files: [], dirs: [] }, true)).toBe('')
  })
  it('read from the folders on disk and put into the agent’s instructions', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'qa-rules-'))
    try {
      writeFileSync(join(dir, 'AGENTS.md'), 'Отвечай кратко.')
      writeFileSync(join(dir, 'CLAUDE.md'), 'Только для Claude.')
      mkdirSync(join(dir, '.claude', 'rules'), { recursive: true })
      writeFileSync(join(dir, '.claude', 'rules', 'db.md'), 'SQL')
      const forClaude = await readPlaceRules([dir], CLAUDE_CODE_RULES)
      expect(forClaude.files.map((f) => f.file)).toEqual(['AGENTS.md'])
      const forAny = await readPlaceRules([dir], [])
      expect(forAny.files.map((f) => f.file)).toEqual(['AGENTS.md', 'CLAUDE.md'])
      expect(forAny.dirs).toEqual([{ place: dir, dir: '.claude/rules', files: ['db.md'] }])
      const pack = buildPack({ agentName: 'ИИ', owner: 'владелец', instructions: '', links: [], folder: [], messages: [{ name: 'Вы', text: 'привет' }], question: 0, budget: 50_000, access: 'lazy', places: [dir], placeRules: forAny })
      expect(pack.system).toContain('Отвечай кратко.')
      expect(pack.system).toContain('Только для Claude.')
      // (how to keep them — the rules, the project's own files — data in their part)
      expect(pack.system).toContain('<r id="project.rules">')
      expect(pack.system).toContain('fs_find AGENTS.md')
      expect(pack.system).toMatch(/<project-rules>\n### .*AGENTS\.md\nОтвечай кратко\./)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
