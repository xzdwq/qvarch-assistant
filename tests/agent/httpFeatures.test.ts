import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AGENT_FEATURES, FOLDER_TABS, HTTP_FEATURES, httpFeatureFiles, REQUEST_TABS } from '../../src/renderer/src/app/http/httpFeatures'
import { httpAgentTools, httpGuideText } from '../../src/renderer/src/app/http/agentTools'
import { httpTools } from '../../src/main/tools/httpTools'
import { loadedText, toolBrief } from '../../src/shared/agent/toolFinder'
import type { ToolCtx } from '../../src/main/mcpTools'

/** The HTTP section's features: each — a folder that says itself; nothing of them listed by hand. */
const DIR = join(__dirname, '../../src/renderer/src/app/http/features')
const folders = readdirSync(DIR).filter((n) => statSync(join(DIR, n)).isDirectory())
const read = (id: string, file: string) => (existsSync(join(DIR, id, file)) ? readFileSync(join(DIR, id, file), 'utf8') : '')
const tools = httpTools({} as ToolCtx)

describe('the HTTP features as modules', () => {
  it('every folder is a feature with its `spec`; the spec and the agent’s part are plain (relative imports, no Vue)', () => {
    for (const f of httpFeatureFiles()) expect(f.spec, f.file).toBeTruthy()
    expect(HTTP_FEATURES.map((f) => f.id).sort()).toEqual(folders.sort())
    for (const id of folders)
      for (const file of ['spec.ts', 'agent.ts', 'guide.ts']) {
        const src = read(id, file)
        for (const m of src.matchAll(/from\s+'([^']+)'/g)) expect(m[1].startsWith('.') && !m[1].endsWith('.vue'), `${id}/${file}: ${m[1]}`).toBe(true)
      }
  })
  it('each says what it is, apart from the others: orders, tabs', () => {
    expect(new Set(HTTP_FEATURES.map((f) => f.order)).size).toBe(HTTP_FEATURES.length)
    for (const tabs of [REQUEST_TABS, FOLDER_TABS]) {
      expect(new Set(tabs.map((t) => t.id)).size).toBe(tabs.length)
      expect(new Set(tabs.map((t) => t.order)).size).toBe(tabs.length)
    }
    for (const f of HTTP_FEATURES) expect(f.about.length, f.id).toBeGreaterThan(10)
  })
  it('a tab has its screen, an agent’s tool — what it does; one that asks its risk — the answer', () => {
    for (const f of HTTP_FEATURES) {
      const [view, ops] = [read(f.id, 'view.ts'), read(f.id, 'ops.ts')]
      expect(view, `${f.id}/view.ts`).toContain('export const view')
      for (const part of ['requestTabs', 'folderTabs'] as const) for (const t of f[part] ?? []) expect(view, `${f.id}: ${t.id}`).toMatch(new RegExp(`${part}: \\{[\\s\\S]*\\b${t.id}: \\{`))
      const own = 'none' in f.ai ? [] : (f.ai.tools ?? [])
      for (const t of own) {
        expect(ops, `${f.id}: ${t.name}`).toMatch(new RegExp(`\\b${t.name}[(:]`))
        if (t.risk === 'asks') expect(ops.match(new RegExp(`\\b${t.name}\\(`, 'g')), t.name).toHaveLength(2)
      }
    }
  })
  it('no two features give an agent the same field; each field is told in the feature’s guide', () => {
    for (const part of ['request', 'folder'] as const) {
      const all = AGENT_FEATURES.flatMap((f) => Object.keys(f.ai[part]?.fields ?? {}))
      expect(new Set(all).size, part).toBe(all.length)
      for (const f of AGENT_FEATURES) for (const k of Object.keys(f.ai[part]?.fields ?? {})) expect(f.ai.guide, `${f.id}: ${k}`).toContain(k)
    }
  })
})

describe('what an agent is told of HTTP, step by step', () => {
  it('a line of each tool; the guide — only with a loaded tool of the feature, once', () => {
    expect(new Set(tools.map((t) => t.name)).size).toBe(tools.length)
    for (const t of tools) expect(toolBrief(t.description).length, t.name).toBeGreaterThan(10)
    const vars = tools.filter((t) => t.name.startsWith('http_vars') || t.name.startsWith('http_env'))
    expect(loadedText(vars, []).match(/<guide of="vars">/g)).toHaveLength(1)
    expect(loadedText(tools.filter((t) => t.name === 'http_list'), [])).not.toContain('<guide')
  })
  it('http_guide: the features a line each, one — in full; an unknown one is said', () => {
    const list = httpGuideText()
    for (const f of HTTP_FEATURES) expect(list).toContain(f.about)
    expect(list).not.toContain(AGENT_FEATURES[0].ai.guide)
    for (const f of AGENT_FEATURES) expect(httpGuideText(f.id)).toContain(f.ai.guide)
    expect(() => httpGuideText('nope')).toThrow(/Есть:/)
  })
  it('a risk that cannot be told is the riskiest', async () => {
    const run = httpTools({ ui: () => Promise.reject(new Error('closed')) } as unknown as ToolCtx).find((t) => t.name === 'http_run')!
    expect(typeof run.risk === 'function' && (await run.risk({ ref: 'x' }))).toBe('risky')
    expect(httpAgentTools().filter((t) => t.risk === 'asks').map((t) => t.name)).toEqual(['http_run', 'http_folder_run'])
  })
})
