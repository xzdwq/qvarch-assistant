import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { APP_SECTIONS } from '../../src/shared/appSections'
import { MENU_PLACES, SECTIONS, sectionModuleFiles } from '../../src/renderer/src/app/sectionModules'
import { benchToolFiles, BENCH_TOOLS } from '../../src/renderer/src/app/tools/benchTools'
import { browserPanelFiles, BROWSER_PANELS } from '../../src/renderer/src/app/browser/panels/browserPanels'
import { PANEL_MODES } from '../../src/shared/browser/sidePanel'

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
  it('every section id main knows has its module, and every module is a section main knows', () => {
    const files = sectionModuleFiles()
    for (const f of files) expect(f.section, `${f.file}: no \`section\``).toBeTruthy()
    expect(files.map((f) => f.id).sort()).toEqual([...APP_SECTIONS].sort())
    expect(SECTIONS.map((s) => s.id).sort()).toEqual([...APP_SECTIONS].sort())
  })
  it('a section’s folder has its screen beside it; a folder with a screen is a section', () => {
    for (const id of APP_SECTIONS) {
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
  it('every panel id the code names has its module and screen; every module is a panel id', () => {
    const files = browserPanelFiles()
    for (const f of files) expect(f.panel, `${f.file}: no \`panel\``).toBeTruthy()
    expect(files.map((f) => f.id).sort()).toEqual([...PANEL_MODES].sort())
    expect(foldersIn(PANELS).sort()).toEqual([...PANEL_MODES].sort())
    for (const id of PANEL_MODES) {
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
