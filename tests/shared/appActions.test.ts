import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { NOTE_STARTERS, starterText } from '../../src/notebook/commands/noteStarters'
import { actionFiles, APP_ACTIONS, appAction, STARTER } from '../../src/renderer/src/app/search/actions/appActions'
import { FEATURE_GRAPH } from '../../src/renderer/src/app/search/features/appFeatures'
import type { AppAction } from '../../src/shared/actions/action'
import { planLine } from '../../src/shared/actions/plan'
import { TOOL_RISKS } from '../../src/shared/agent/toolPolicy'
import { isValueType, valueType } from '../../src/shared/values/values'

const DIR = join(__dirname, '../../src/renderer/src/app/search/actions')
/** The names of `runs` in an owner's file (it is the window's: read as text). */
const runNames = (file: string): string[] => {
  const text = readFileSync(file, 'utf8')
  const body = text.slice(text.indexOf('export const runs'))
  return [...body.matchAll(/^ {2}(?:async )?(\w+)(?=[:(])/gm)].map((m) => m[1])
}

describe('the app’s actions: said by their owners', () => {
  it('every one said is done, and every one done is said', () => {
    expect(actionFiles().length).toBeGreaterThan(5)
    for (const { file, set } of actionFiles()) {
      expect(set, `${file}: no \`actions\``).toBeTruthy()
      const runs = join(dirname(join(DIR, file)), 'actionRuns.ts')
      expect(existsSync(runs), runs).toBe(true)
      expect(runNames(runs).sort(), runs).toEqual(Object.keys(set!.actions).sort())
    }
  })
  it('each once; its owner, what it goes with and its types are there', () => {
    const ids = APP_ACTIONS.map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const a of APP_ACTIONS) {
      for (const f of [a.home, ...(a.relates ?? [])]) expect(FEATURE_GRAPH.get(f), `${a.id} → ${f}`).toBeTruthy()
      for (const [name, p] of Object.entries(a.takes ?? {})) {
        expect(isValueType(p.type), `${a.id}.${name}: ${p.type}`).toBe(true)
        expect(p.type === 'choice', `${a.id}.${name}`).toBe(!!p.options?.length)
      }
      if (a.gives) expect(isValueType(a.gives), `${a.id} → ${a.gives}`).toBe(true)
      expect(TOOL_RISKS).toContain(a.risk)
      expect(a.about.length, a.id).toBeGreaterThan(5)
      if (a.ai !== true) expect(a.ai.none.length, a.id).toBeGreaterThan(10)
      if (a.bridge) expect(a.risk, a.id).not.toBe('risky')
    }
  })
  it('its line names only what it takes', () => {
    for (const a of APP_ACTIONS) for (const m of a.line?.matchAll(/\{(\w+)\}/g) ?? []) expect(Object.keys(a.takes ?? {}), `${a.id}: ${m[0]}`).toContain(m[1])
    expect(planLine([{ do: 'browser.open', with: { url: 'https://example.com' } }], appAction)).toBe('Открыть example.com')
  })
  it('one asked to create finds what can be created, the sections’ own before the ready components', () => {
    const named = (q: string): AppAction[] => FEATURE_GRAPH.find(q).filter((f) => f.feature.way === 'run').map((f) => appAction(f.feature.id.slice('action:'.length))!)
    expect(named('создать').map((a) => a.id)).toEqual(expect.arrayContaining(['notebook.new', 'notebook.newBoard', 'notebook.newFolder', 'work.newTask', 'http.newRequest', 'terminal.newShell', 'agent.newChat']))
    expect(named('создать').slice(0, 5).map((a) => a.id)).toEqual(['notebook.new', 'notebook.newBoard', 'notebook.newFolder', 'work.newTask', 'http.newRequest'])
    expect(named('Новая заметка')[0].id).toBe('notebook.new')
    expect(named('новая').slice(0, 4).every((a) => !a.id.startsWith(STARTER))).toBe(true)
    expect(named('http').map((a) => a.id)).toEqual(expect.arrayContaining([`${STARTER}.http`, 'http.newRequest']))
  })
})

describe('a new note begun with a component', () => {
  it('every one offered gives its text; one that asks for something first is not offered', () => {
    for (const { command } of NOTE_STARTERS) expect(starterText(command.id, {}).trim().length, command.id).toBeGreaterThan(0)
    const ids = NOTE_STARTERS.map((s) => s.command.id)
    expect(ids).toEqual(expect.arrayContaining(['http', 'sql', 'table']))
    for (const no of ['audio', 'image', 'emoji', 'chat', 'board']) expect(ids).not.toContain(no)
    expect(starterText('http', {})).toMatch(/^```http name=resp\nGET https:\/\//)
    expect(() => starterText('emoji', {})).toThrow('emoji')
  })
})

describe('the settings said as data', () => {
  it('its action takes the value by the setting’s limits', () => {
    expect(appAction('look.radius')!.takes!.value).toMatchObject({ type: 'number', min: 0, max: 14 })
    expect(valueType(appAction('look.mono')!.takes!.value.type).read('true')).toBe(true)
  })
})
