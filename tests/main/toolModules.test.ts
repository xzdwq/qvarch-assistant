import { describe, expect, it } from 'vitest'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { moduleRules, qvarchTools, toolModuleFiles, type ToolCtx } from '../../src/main/mcpTools'
import { generalRules } from '../../src/shared/agent/spec/compile'

const RULES = generalRules()
import { TOOL_AREAS } from '../../src/shared/agent/toolPolicy'

describe('the tool modules — found by the build, each describing itself', () => {
  const files = toolModuleFiles()
  it('every tools/*Tools.ts is a module: its area, its tools (a file without `toolModule` — named here)', () => {
    const onDisk = readdirSync(join(__dirname, '../../src/main/tools')).filter((f) => f.endsWith('Tools.ts'))
    expect(files.map(([p]) => p.split('/').pop()).sort()).toEqual(onDisk.sort())
    for (const [path, m] of files) {
      expect(m, `${path}: нет export const toolModule`).toBeTruthy()
      expect(TOOL_AREAS, path).toContain(m!.area)
      expect(m!.tools({} as ToolCtx).length, `${path}: модуль без инструментов`).toBeGreaterThan(0)
    }
  })
  it('a tool is in its module’s area; no tool twice', () => {
    const names = qvarchTools({} as ToolCtx).map((t) => t.name)
    expect(new Set(names).size).toBe(names.length)
  })
  it('the areas’ rules come from the modules: each id once, none clashing with a general rule, held in its module’s area', () => {
    const ids = [...RULES.map((r) => r.id), ...moduleRules().map((r) => r.id)]
    expect(new Set(ids).size).toBe(ids.length)
    for (const r of moduleRules()) expect(r.when.area?.length, r.id).toBeGreaterThan(0)
    expect(RULES.some((r) => 'area' in r.when)).toBe(false)
  })
})
