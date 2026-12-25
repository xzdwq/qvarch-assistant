import { describe, expect, it } from 'vitest'
import type { TermPreset } from '../src/shared/terminal'
import { commandPieces, movePresetRow, presetFields, presetGroups, presetRows, renamePresetGroup, shiftPresetGroup } from '../src/shared/terminalPresets'
import { renderPreset } from '../src/main/terminal/presetVariables'

describe('the values a preset asks for', () => {
  it('{{?name}} has to be filled, with a default it does not; each name once', () => {
    expect(presetFields('postgresql://{{?user}}:{{?password}}@localhost:{{ ?port = 5432 }}/{{?user}}{{?opts=}}')).toEqual([
      { label: 'user', def: '', required: true, secret: false },
      { label: 'password', def: '', required: true, secret: true },
      { label: 'port', def: '5432', required: false, secret: false },
      { label: 'opts', def: '', required: false, secret: false },
    ])
  })
  it('ask(…) questions: each once, with the default; variables and JS with ? are not questions', () => {
    expect(presetFields(`git commit -m "[{{ task }}] {{ ask('Текст') }}" && echo {{ ask("Текст") }} {{ ask('Ключ', 'ABC-') }}`)).toEqual([
      { label: 'Текст', def: '', required: false, secret: false },
      { label: 'Ключ', def: 'ABC-', required: false, secret: false },
    ])
    expect(presetFields("git status {{ user }} {{ dirty ? 'a' : 'b' }}")).toEqual([])
  })
  it('the preview: the asked places apart, everything else as written', () => {
    expect(commandPieces("a {{?x}}-{{ user }} {{ ask('Q') }}")).toEqual([{ text: 'a ' }, { text: '{{?x}}', field: 'x' }, { text: '-{{ user }} ' }, { text: "{{ ask('Q') }}", field: 'Q' }])
    expect(commandPieces('ls')).toEqual([{ text: 'ls' }])
  })
  it('the command gets the answers as they are — not read again, an empty one is not a lost variable', () => {
    const src = { cwd: 'C:\\', vars: [], shell: 'powershell.exe' }
    expect(renderPreset(src, 'x://{{?user}}:{{?password}}@h:{{?port=5432}}', { user: 'me', password: '$&{{ 1+1 }}' })).toEqual({ text: 'x://me:$&{{ 1+1 }}@h:5432', empty: [] })
    expect(renderPreset(src, 'a{{?opts=}}', { opts: '' })).toEqual({ text: 'a', empty: [] })
  })
})

describe('the presets\' groups', () => {
  const p = (id: string, group?: string): TermPreset => ({ id, name: id, cmd: id, run: true, ...(group ? { group } : {}) })
  const list = [p('a'), p('b', 'G'), p('c', 'H'), p('d', 'G')]
  const none = new Set<string>()
  const look = (l: TermPreset[]) => l.map((x) => `${x.group ?? ''}/${x.id}`)
  const drag = (keep: string, l = list) => ({ keep, groups: presetGroups(l) })

  it('listed: no group first, then the groups; a folded one — its head only', () => {
    const names = (f: Set<string>) => presetRows(list, f).map((r) => (r.kind === 'group' ? `[${r.name} ${r.count}]` : r.preset.id))
    expect(names(none)).toEqual(['a', '[G 2]', 'b', 'd', '[H 1]', 'c'])
    expect(names(new Set(['G']))).toEqual(['a', '[G 2]', '[H 1]', 'c'])
  })
  it('dragged under a head — joins that group; over the first head — leaves every group', () => {
    expect(look(movePresetRow(list, none, drag('a'), 0, 2))).toEqual(['G/b', 'G/a', 'G/d', 'H/c'])
    expect(look(movePresetRow(list, none, drag('d'), 3, 0))).toEqual(['/d', '/a', 'G/b', 'H/c'])
  })
  it('a group emptied by a drag keeps its head till the drop: the rows stay where the pointer sees them', () => {
    const d = drag('c')
    const next = movePresetRow(list, none, d, 5, 2)
    expect(look(next)).toEqual(['/a', 'G/c', 'G/b', 'G/d'])
    const rows = presetRows(next, none, d)
    expect(rows[2]).toMatchObject({ preset: { id: 'c' } })
    expect(rows[5]).toMatchObject({ kind: 'group', name: 'H', count: 0 })
  })
  it('dragged into a folded group — still seen while dragged', () => {
    const f = new Set(['G'])
    const next = movePresetRow(list, f, drag('a'), 0, 1)
    expect(look(next)).toEqual(['G/a', 'G/b', 'G/d', 'H/c'])
    expect(presetRows(next, f, drag('a'))[1]).toMatchObject({ preset: { id: 'a' } })
  })
  it('renamed, joined, taken apart (the presets stay), moved among the groups', () => {
    expect(look(renamePresetGroup(list, 'G', 'H'))).toEqual(['/a', 'H/b', 'H/c', 'H/d'])
    expect(look(renamePresetGroup(list, 'G', ''))).toEqual(['/a', '/b', 'H/c', '/d'])
    expect(presetGroups(shiftPresetGroup(list, 'H', -1))).toEqual(['H', 'G'])
    expect(shiftPresetGroup(list, 'G', -1)).toBe(list)
  })
})
