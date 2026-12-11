import { describe, expect, it } from 'vitest'
import type { CommandContext } from '../../src/notebook/commands/command'
import {
  addPreset,
  addPresetItem,
  currentPreset,
  EMPTY_PRESET_STORE,
  freePresetName,
  movePresetItem,
  PRESET_COMMANDS,
  presetInitials,
  presetTextSign,
  readPresetStore,
  removePreset,
  stepPreset,
  updatePresetItem,
  type PresetItem,
} from '../../src/notebook/commands/notePresets'
import { composePreset, isInlinePreset, presetSteps } from '../../src/notebook/commands/presetPieces'

/** A context whose names count the text given as written (as the editor's does). */
const ctxWith = (written: string): CommandContext => ({
  latin: false,
  notePath: 'n.md',
  freeName(base) {
    for (let n = 1; ; n++) {
      const name = n === 1 ? base : `${base}${n}`
      if (!new RegExp(`name=${name}(\\s|$)`, 'm').test(written)) return name
    }
  },
  newestListName: () => undefined,
  firstDbConnection: () => 'db',
  currentSiteUrl: () => 'https://',
  now: () => new Date(2026, 0, 2, 3, 4),
  dateFormat: () => 'YYYY-MM-DD',
  newId: () => 'id1',
})
const item = (kind: 'line' | 'word', text: string, id = text): PresetItem => ({ id, kind, text })

describe('note templates: the store', () => {
  it('reads what was kept, dropping what is broken or no longer a command', () => {
    const s = readPresetStore({
      presets: [{ id: 'a', name: 'A', items: [{ id: '1', kind: 'component', command: 'chat' }, { id: '2', kind: 'component', command: 'gone' }, { id: '3', kind: 'word', text: '' }, { id: '4', kind: 'line', text: '' }, { id: '5', kind: 'x' }] }, { id: 'b' }],
      current: 'zzz',
    })
    expect(s.presets).toHaveLength(1)
    expect(s.presets[0].items.map((i) => i.id)).toEqual(['1', '4'])
    expect(s.current).toBeUndefined()
    expect(readPresetStore('junk')).toEqual(EMPTY_PRESET_STORE)
  })
  it('a command that asks something each time is never a template item', () => {
    expect(readPresetStore({ presets: [{ id: 'a', name: 'A', items: [{ id: '1', kind: 'component', command: 'emoji' }] }] }).presets[0].items).toEqual([])
    expect(PRESET_COMMANDS.map((c) => c.id)).not.toContain('image')
  })
  it('adds after the current one and makes it current; removing the current picks its neighbour', () => {
    let s = addPreset(EMPTY_PRESET_STORE, 'a', 'A')
    s = addPreset(s, 'b', 'B')
    s = addPreset({ ...s, current: 'a' }, 'c', '')
    expect(s.presets.map((p) => p.id)).toEqual(['a', 'c', 'b'])
    expect(currentPreset(s)?.name).toBe('Шаблон 1')
    expect(removePreset(s, 'c').current).toBe('b')
    expect(removePreset(removePreset(s, 'b'), 'c').current).toBe('a')
    expect(stepPreset(s, 1).current).toBe('b')
    expect(stepPreset(stepPreset(s, 1), 1).current).toBe('a')
  })
  it('free names: numbered, a copy by its own name', () => {
    const s = addPreset(addPreset(EMPTY_PRESET_STORE, 'a', 'Шаблон 1'), 'b', 'Задачи')
    expect(freePresetName(s)).toBe('Шаблон 2')
    expect(freePresetName(s, 'Задачи')).toBe('Задачи 2')
  })
  it('moves an item to a gap, an emptied word goes away', () => {
    let s = addPreset(EMPTY_PRESET_STORE, 'a', 'A')
    for (const t of ['x', 'y', 'z']) s = addPresetItem(s, 'a', item('line', t))
    const order = (st: typeof s) => st.presets[0].items.map((i) => i.id)
    expect(order(movePresetItem(s, 'a', 'x', 3))).toEqual(['y', 'z', 'x'])
    expect(order(movePresetItem(s, 'a', 'z', 0))).toEqual(['z', 'x', 'y'])
    expect(order(movePresetItem(s, 'a', 'y', 1))).toEqual(['x', 'y', 'z'])
    expect(order(updatePresetItem(s, 'a', { id: 'y', kind: 'word', text: '' }))).toEqual(['x', 'z'])
  })
  it('signs for the narrow panel', () => {
    expect(presetInitials('Задачи дня')).toBe('ЗД')
    expect(presetInitials('отчёт')).toBe('ОТ')
    expect(presetTextSign('Задача: ')).toBe('Зад')
    expect(presetTextSign(': ')).toBe(':')
  })
})

describe('note templates: what goes into the note', () => {
  it('every command a template offers puts in without asking', () => {
    for (const c of PRESET_COMMANDS) {
      const e = (c.preset || c.run)(ctxWith(''))
      expect(e.kind, c.id).not.toBe('request')
      if (e.kind === 'insertText') expect(e.keepMenu, c.id).toBeFalsy()
    }
  })
  it('the order of the items; props and things to make stay for the editor', () => {
    const steps = presetSteps([{ id: '1', kind: 'component', command: 'props' }, item('line', ''), item('line', 'Задача: '), { id: '4', kind: 'component', command: 'chat' }], ctxWith)
    expect(steps).toEqual([{ kind: 'props' }, { kind: 'line', text: '' }, { kind: 'line', text: 'Задача: ' }, { kind: 'make', what: 'chat' }])
  })
  it('two tables of a template get names of their own', () => {
    const steps = presetSteps([{ id: '1', kind: 'component', command: 'table' }, { id: '2', kind: 'component', command: 'table' }], ctxWith)
    const names = steps.map((s) => ('text' in s ? /name=(\w+)/.exec(s.text)?.[1] : undefined))
    expect(names).toEqual(['table', 'table2'])
  })
  it('a word glues to the line before it; a component stands apart from text and leaves a line after it', () => {
    const md = composePreset(
      [
        { kind: 'line', text: 'Задача:' },
        { kind: 'word', text: ' срочно' },
        { kind: 'block', text: '```chat\nid: 1\n```' },
        { kind: 'word', text: 'после' },
      ],
      { prev: '' },
    )
    expect(md).toBe('Задача: срочно\n\n```chat\nid: 1\n```\nпосле')
    expect(composePreset([{ kind: 'block', text: '---' }], { prev: 'текст' })).toBe('\n---\n')
    expect(composePreset([{ kind: 'block', text: '---' }], { prev: '', next: '' })).toBe('---')
    expect(composePreset([{ kind: 'line', text: '' }, { kind: 'line', text: 'a' }], { prev: 'x' })).toBe('\na')
  })
  it('only words go right into the line', () => {
    expect(isInlinePreset([{ kind: 'word', text: 'a' }])).toBe(true)
    expect(isInlinePreset([{ kind: 'word', text: 'a' }, { kind: 'line', text: 'b' }])).toBe(false)
    expect(isInlinePreset([])).toBe(false)
  })
})
