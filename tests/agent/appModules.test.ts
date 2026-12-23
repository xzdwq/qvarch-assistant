import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MENU_PLACES, SECTIONS, sectionModuleFiles } from '../../src/renderer/src/app/sectionModules'
import { benchToolFiles, BENCH_TOOLS } from '../../src/renderer/src/app/tools/benchTools'
import { browserPanelFiles, BROWSER_PANELS } from '../../src/renderer/src/app/browser/panels/browserPanels'
import { SETTINGS_PAGES, settingsPageFiles } from '../../src/renderer/src/app/settings/settingsPages'
import { WORK_TABS, workTabFiles } from '../../src/renderer/src/app/work/workTabs'
import { TERM_SIDE_TABS, termSideTabFiles } from '../../src/renderer/src/app/terminal/termSideTabs'

/** The window's modules: each feature — a folder that says itself (its entry file), its screen beside it; nothing listed by hand. */
const APP = join(__dirname, '../../src/renderer/src/app')
const foldersIn = (dir: string): string[] => readdirSync(dir).filter((n) => statSync(join(dir, n)).isDirectory())
/** An entry file reads only relative modules (main and the tests read it too — no `@/` aliases, no Vue). */
const plainEntry = (file: string) => {
  const src = readFileSync(file, 'utf8')
  const from = [...src.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1])
  for (const f of from) expect(f.startsWith('.'), `${file}: ${f}`).toBe(true)
  expect(src, file).not.toMatch(/\.vue'/)
}

describe('the window’s sections as modules', () => {
  it('every section file gives its `section`: the sections are the modules found', () => {
    const files = sectionModuleFiles()
    for (const f of files) expect(f.section, `${f.file}: no \`section\``).toBeTruthy()
    expect(SECTIONS.map((s) => s.id).sort()).toEqual(files.map((f) => f.id).sort())
  })
  it('a section’s folder has its screen beside it; a folder with a screen is a section', () => {
    for (const { id } of SECTIONS) {
      expect(existsSync(join(APP, id, 'view.ts')), `app/${id}/view.ts`).toBe(true)
      plainEntry(join(APP, id, 'section.ts'))
    }
    for (const dir of foldersIn(APP))
      if (existsSync(join(APP, dir, 'view.ts'))) expect(existsSync(join(APP, dir, 'section.ts')), `app/${dir}/section.ts`).toBe(true)
  })
  it('each says what it is: a name, a line, what the agent does there; the orders apart', () => {
    for (const s of SECTIONS) {
      expect(s.label.length, s.id).toBeGreaterThan(0)
      expect(s.hint.length, s.id).toBeGreaterThan(5)
      expect(s.ai, s.id).toBeTruthy()
    }
    expect(new Set(SECTIONS.map((s) => s.order)).size).toBe(SECTIONS.length)
  })
  it('what an agent may ask opened: a field is one section’s (the `app_open` target)', () => {
    const fields = SECTIONS.flatMap((s) => Object.keys(s.opens ?? {}))
    expect(new Set(fields).size).toBe(fields.length)
    for (const s of SECTIONS) for (const [k, v] of Object.entries(s.opens ?? {})) expect(v.length, `${s.id}.${k}`).toBeGreaterThan(3)
  })
  it('what may stand in «Инструменты» comes from the modules', () => {
    for (const id of MENU_PLACES.byDefault) expect(MENU_PLACES.movable).toContain(id)
    expect(MENU_PLACES.tools).toEqual(BENCH_TOOLS.map((t) => t.id))
  })
})

describe('the browser’s side panels as modules', () => {
  const PANELS = join(APP, 'browser/panels')
  it('every panel folder is a panel: its `panel` and its screen', () => {
    const files = browserPanelFiles()
    for (const f of files) expect(f.panel, `${f.file}: no \`panel\``).toBeTruthy()
    expect(BROWSER_PANELS.map((p) => p.id).sort()).toEqual(foldersIn(PANELS).sort())
    for (const id of foldersIn(PANELS)) {
      expect(existsSync(join(PANELS, id, 'view.ts')), `panels/${id}/view.ts`).toBe(true)
      plainEntry(join(PANELS, id, 'panel.ts'))
    }
  })
  it('each says its name, hint, icon; the orders apart', () => {
    for (const p of BROWSER_PANELS) {
      expect(p.label.length, p.id).toBeGreaterThan(0)
      expect(p.title.length, p.id).toBeGreaterThan(5)
      expect(p.icon.length, p.id).toBeGreaterThan(0)
    }
    expect(new Set(BROWSER_PANELS.map((p) => p.order)).size).toBe(BROWSER_PANELS.length)
  })
})

describe('«Инструменты»’s tools as modules', () => {
  const TOOLS = join(APP, 'tools')
  it('every folder is a described tool with its screen', () => {
    const files = benchToolFiles()
    for (const [file, t] of files) expect(t, `${file}: no \`tool\``).toBeTruthy()
    const dirs = foldersIn(TOOLS)
    expect(files.map(([f]) => f.split('/')[1]).sort()).toEqual(dirs.sort())
    for (const d of dirs) {
      expect(existsSync(join(TOOLS, d, 'view.ts')), `tools/${d}/view.ts`).toBe(true)
      plainEntry(join(TOOLS, d, 'tool.ts'))
    }
  })
  it('each says what it is and what the agent does with it', () => {
    for (const t of BENCH_TOOLS) {
      expect(t.label.length, t.id).toBeGreaterThan(0)
      expect(t.hint.length, t.id).toBeGreaterThan(5)
      expect(t.ai, t.id).toBeTruthy()
    }
    expect(new Set(BENCH_TOOLS.map((t) => t.order)).size).toBe(BENCH_TOOLS.length)
  })
})

describe('the settings’ sections as modules', () => {
  const PAGES = join(APP, 'settings/pages')
  it('every folder is a described section with its panels beside it', () => {
    const files = settingsPageFiles()
    for (const f of files) expect(f.page, `${f.file}: no \`page\``).toBeTruthy()
    const dirs = foldersIn(PAGES)
    expect(files.map((f) => f.id).sort()).toEqual(dirs.sort())
    for (const d of dirs) {
      expect(existsSync(join(PAGES, d, 'view.ts')), `settings/pages/${d}/view.ts`).toBe(true)
      plainEntry(join(PAGES, d, 'page.ts'))
    }
  })
  it('each says its name, icon and what the agent does with it; the orders apart', () => {
    expect(SETTINGS_PAGES.length).toBeGreaterThan(0)
    for (const p of SETTINGS_PAGES) {
      expect(p.label.length, p.id).toBeGreaterThan(0)
      expect(p.icon.length, p.id).toBeGreaterThan(0)
      expect(p.ai, p.id).toBeTruthy()
    }
    expect(new Set(SETTINGS_PAGES.map((p) => p.order)).size).toBe(SETTINGS_PAGES.length)
  })
})

describe('«Моя работа»’s tabs as modules', () => {
  const TABS = join(APP, 'work/tabs')
  it('every folder is a described tab with its screen beside it', () => {
    const files = workTabFiles()
    for (const f of files) expect(f.tab, `${f.file}: no \`tab\``).toBeTruthy()
    const dirs = foldersIn(TABS)
    expect(files.map((f) => f.id).sort()).toEqual(dirs.sort())
    for (const d of dirs) {
      expect(existsSync(join(TABS, d, 'view.ts')), `work/tabs/${d}/view.ts`).toBe(true)
      plainEntry(join(TABS, d, 'tab.ts'))
    }
    // a day asked for is shown on the board's tab
    expect(dirs).toContain('work')
  })
  it('each says its name and what the agent does there; the orders apart', () => {
    for (const t of WORK_TABS) {
      expect(t.label.length, t.id).toBeGreaterThan(0)
      expect(t.ai, t.id).toBeTruthy()
    }
    expect(new Set(WORK_TABS.map((t) => t.order)).size).toBe(WORK_TABS.length)
  })
})

describe('the terminal’s side tabs as modules', () => {
  const TABS = join(APP, 'terminal/sideTabs')
  it('every tab folder is a tab: its `tab` and its list', () => {
    const files = termSideTabFiles()
    for (const f of files) expect(f.tab, `${f.file}: no \`tab\``).toBeTruthy()
    expect(TERM_SIDE_TABS.map((t) => t.id).sort()).toEqual(foldersIn(TABS).sort())
    expect(TERM_SIDE_TABS.filter((t) => t.opensFirst).length).toBeLessThanOrEqual(1)
    for (const id of foldersIn(TABS)) {
      expect(existsSync(join(TABS, id, 'view.ts')), `terminal/sideTabs/${id}/view.ts`).toBe(true)
      plainEntry(join(TABS, id, 'tab.ts'))
    }
  })
  it('each says its name, icon, what the agent does with it; the orders apart', () => {
    for (const t of TERM_SIDE_TABS) {
      expect(t.label.length, t.id).toBeGreaterThan(0)
      expect(t.icon.length, t.id).toBeGreaterThan(0)
      expect(t.ai, t.id).toBeTruthy()
    }
    expect(new Set(TERM_SIDE_TABS.map((t) => t.order)).size).toBe(TERM_SIDE_TABS.length)
  })
})
