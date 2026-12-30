import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { APP_ACTIONS, appAction } from '../../src/renderer/src/app/search/actions/appActions'
import { SECTIONS } from '../../src/renderer/src/app/sectionModules'
import { MENU } from '../../src/renderer/src/app/shell/actions'

/** All the app does is in its search by itself: a kind of modules added and not given to the search fails here. */

const SRC = join(__dirname, '../../src')
const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.ts'))
  .map((f) => ({ path: join(SRC, f), text: readFileSync(join(SRC, f), 'utf8') }))

/** Each type of the app’s objects: what it is made from, its own fields. */
const TYPES = new Map(
  files.flatMap(({ text }) => [...text.matchAll(/^(?:export )?(?:interface|type) (\w+)(?:<[^>]*>)?(?:(?: extends| =) ([^{\n]*?))?(?: &)? \{(.*?)(?:^\}|\}$)/gms)].map((m) => [m[1], { from: (m[2] ?? '').match(/\w+/g) ?? [], body: m[3] }] as const)),
)
/** Such a module is a function of the app: it says the words it is looked for by, or what the AI does with it. */
const isFunction = (type: string): boolean => {
  const t = TYPES.get(type)
  return !!t && (/^ {2}(?:words|ai)\??:/m.test(t.body) || t.from.some(isFunction))
}
/** The collectors: the file, the type of its modules. */
const COLLECTORS = files.flatMap(({ path, text }) => [...text.matchAll(/import\.meta\.glob<(\w+)(?: \| undefined)?>/g)].map((m) => ({ path, type: m[1] })))

const KINDS = join(SRC, 'renderer/src/app/search/features')
const given = new Set(
  readdirSync(KINDS, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => join(KINDS, d.name, 'kind.ts'))
    .flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/from '([^']+)'/g)].map((m) => `${resolve(dirname(file), m[1])}.ts`)),
)

describe('every function of the app is in its search', () => {
  it('each collector of functions is taken by a kind of the search', () => {
    const functions = COLLECTORS.filter((c) => isFunction(c.type))
    expect(functions.map((c) => c.type)).toEqual(expect.arrayContaining(['SectionModule', 'BenchTool', 'BrowserPanel', 'SettingsPage', 'WorkTab', 'TermSideTab', 'HttpFeature', 'BlockSpec', 'GeneralCommand', 'ThingKind']))
    for (const c of functions) expect(given.has(c.path), `${c.type} (${c.path}): нет app/search/features/<вид>/kind.ts`).toBe(true)
  })
  it('the header’s menu has nothing of its own: each item is an action, the settings — a section', () => {
    for (const name of Object.keys(MENU)) expect(appAction(`shell.${name}`)?.title, name).toBe(MENU[name].title)
    expect(Object.keys(MENU)).toEqual(expect.arrayContaining(['reload', 'devtools', 'guide', 'info', 'quit']))
    expect(SECTIONS.some((s) => s.id === 'settings')).toBe(true)
    const menu = readFileSync(join(SRC, 'renderer/src/app/shell/AppMenu.vue'), 'utf8')
    expect(menu).not.toContain('qa.command')
  })
  it('leaving the app is asked about first, and is the person’s only', () => {
    expect(appAction('shell.quit')).toMatchObject({ risk: 'risky', ai: { none: expect.any(String) } })
  })
  it('an owner’s actions are done beside them', () => {
    expect(APP_ACTIONS.length).toBeGreaterThan(50)
    expect(existsSync(join(SRC, 'renderer/src/app/shell/actionRuns.ts'))).toBe(true)
  })
})
