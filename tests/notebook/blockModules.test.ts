import { describe, expect, it } from 'vitest'
import { readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { ALL_BLOCK_SPECS, BLOCK_KINDS, blockSpecFiles, RUNNABLE_KINDS } from '../../src/notebook/blocks/specs'
import { componentCatalog, sampleOf } from '../../src/notebook/blocks/catalog'
import { generalCommandFiles, GENERAL_COMMANDS } from '../../src/notebook/commands/generalCommands'
import { isNoteCommandId } from '../../src/notebook/commands/registry'
import { COMPONENT_GROUPS } from '../../src/notebook/commands/commandGroups'
import { TOOLBAR } from '../../src/notebook/editor/toolbar/toolbarItems'
import { runnerKinds } from '../../src/notebook/engine/runners'

const BLOCKS = join(__dirname, '../../src/notebook/blocks')
/** The block modules as they lie on disk: a folder each. */
const folders = readdirSync(BLOCKS, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
const has = (kind: string, file: string) => existsSync(join(BLOCKS, kind, file))

describe('a block is a module: its folder, its spec, what it tells the AI', () => {
  it('every block folder is a kind: its spec.ts gives `spec` of the folder’s kind, and it has its view', () => {
    for (const f of folders) {
      expect(has(f, 'spec.ts'), `${f}: нет spec.ts`).toBe(true)
      expect(has(f, 'view.ts'), `${f}: нет view.ts`).toBe(true)
    }
    for (const [file, spec] of blockSpecFiles()) {
      expect(spec, `${file}: нет export const spec`).toBeTruthy()
      expect(file.split('/').at(-2), `${file}: kind не совпадает с папкой`).toBe(spec!.kind)
    }
    expect([...BLOCK_KINDS].sort()).toEqual([...folders].sort())
  })
  it('a kind runs exactly when its spec says so: then it has run.ts and its runner', () => {
    for (const s of ALL_BLOCK_SPECS) expect(has(s.kind, 'run.ts'), `${s.kind}: run.ts ≠ runnable`).toBe(!!s.runnable)
    expect(runnerKinds().sort()).toEqual([...RUNNABLE_KINDS].sort())
  })
  it('what each tells the AI holds: a sample — there is one; none — a reason given', () => {
    for (const s of ALL_BLOCK_SPECS) {
      if ('sample' in s.ai) expect(sampleOf(s), `${s.kind}: sample без команды «@»`).toBeTruthy()
      if ('none' in s.ai) expect(s.ai.none.trim(), s.kind).not.toBe('')
      if ('guide' in s.ai) expect(s.ai.guide.trim(), s.kind).not.toBe('')
    }
  })
})

describe('a general «@» command is a module: its file, its place, what it tells the AI', () => {
  it('every general/*.ts gives its `command`, its id named after the file', () => {
    expect(generalCommandFiles().length).toBeGreaterThan(0)
    for (const [file, c] of generalCommandFiles()) {
      expect(c, `${file}: нет export const command`).toBeTruthy()
      expect(file.split('/').at(-1), file).toBe(`${c!.id}.ts`)
    }
  })
  it('each says what the AI is told of it; one told is no block kind (the AI names it by its id)', () => {
    for (const c of GENERAL_COMMANDS) {
      if ('none' in c.ai) expect(c.ai.none.trim(), c.id).not.toBe('')
      if ('guide' in c.ai) expect(c.ai.guide.trim(), c.id).not.toBe('')
    }
    const kinds = componentCatalog().map((c) => c.kind)
    expect(new Set(kinds).size).toBe(kinds.length)
  })
  it('every «@» command is in a group of the components’ menu; the toolbar names only commands there are', () => {
    for (const c of [...ALL_BLOCK_SPECS.flatMap((s) => s.commands ?? []), ...GENERAL_COMMANDS]) expect(COMPONENT_GROUPS, c.id).toContain(c.group)
    const named = TOOLBAR.flatMap((g) => g.entries.flatMap((e) => (e.kind === 'button' ? [e.item] : e.kind === 'menu' ? e.items : []))).flatMap((i) => (i.action.kind === 'command' ? [i.action.id] : []))
    expect(named.length).toBeGreaterThan(0)
    for (const id of named) expect(isNoteCommandId(id), id).toBe(true)
  })
})
