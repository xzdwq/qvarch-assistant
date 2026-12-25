import { describe, expect, it, vi } from 'vitest'
import { EditorState } from '@codemirror/state'
import { ALL_BLOCK_SPECS } from '../../src/notebook/blocks/specs'
import { GENERAL_COMMANDS } from '../../src/notebook/commands/generalCommands'
import { isSafeCommand, SAFE_COMMANDS } from '../../src/notebook/commands/registry'
import { componentRanges, componentRangesField } from '../../src/notebook/editor/components/componentField'
import { privateText } from '../../src/notebook/editor/privateText'
import { SAFE_TOOLBAR } from '../../src/notebook/editor/toolbar/toolbarItems'
import { setRunApi } from '../../src/notebook/engine/runApi'
import { flushRuns, forgetRuns, loadedRuns, publishGathered } from '../../src/notebook/engine/runStore'
import { safePath } from '../../src/shared/safe/safePath'

describe('what a document of the safe may hold', () => {
  it('the components that keep all they have in it', () => {
    expect(ALL_BLOCK_SPECS.filter((s) => s.safe).map((s) => s.kind).sort()).toEqual(['browser', 'callout', 'chart', 'code', 'data', 'image', 'mermaid', 'shell', 'table', 'toc', 'toggle'])
    expect(GENERAL_COMMANDS.filter((c) => c.safe).map((c) => c.id).sort()).toEqual(['code', 'currency', 'date', 'divider', 'emoji', 'props', 'todo'])
  })
  it('its toolbar offers only its own commands', () => {
    const items = SAFE_TOOLBAR.flatMap((g) => g.entries).flatMap((e) => (e.kind === 'button' ? [e.item] : e.kind === 'menu' ? e.items : []))
    const ids = items.flatMap((i) => (i.action.kind === 'command' ? [i.action.id] : []))
    expect(ids.length).toBeGreaterThan(0)
    expect(ids.filter((id) => !isSafeCommand(id))).toEqual([])
    expect(SAFE_COMMANDS.length).toBeGreaterThanOrEqual(ids.length)
  })
  it('the others stay text', () => {
    const doc = ['```http name=a', 'GET /', '```', '', '| a |', '|---|', '| 1 |'].join('\n')
    const kinds = (safe: boolean) => componentRanges(EditorState.create({ doc, extensions: [privateText.of(safe), componentRangesField] })).map((r) => r.kind)
    expect(kinds(false)).toEqual(['http', 'table'])
    expect(kinds(true)).toEqual(['table'])
  })
})

describe('its blocks’ results', () => {
  it('are kept and read by the safe, never beside the notes', async () => {
    const kept = new Map<string, string>()
    const runLoad = vi.fn(async () => undefined)
    const runSave = vi.fn(async () => undefined)
    setRunApi({
      runLoad,
      runSave,
      safeLoadRuns: async (id: string) => kept.get(id),
      safeSaveRuns: async (id: string, json: string) => void kept.set(id, json),
    } as unknown as Parameters<typeof setRunApi>[0])
    const path = safePath('abc')
    await loadedRuns(path)
    publishGathered(path, 'rows', [1, 2], 'code', 'x')
    await flushRuns()
    expect(JSON.parse(kept.get('abc')!).ctx.rows.value).toEqual([1, 2])
    // (locked, then opened again)
    forgetRuns(path)
    expect((await loadedRuns(path)).ctx.rows.value).toEqual([1, 2])
    expect(runLoad).not.toHaveBeenCalled()
    expect(runSave).not.toHaveBeenCalled()
  })
})
