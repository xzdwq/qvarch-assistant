import { readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * No component is registered globally: one used in a template without its import renders as an unknown empty element
 * (a button with no icon — invisible) and nothing complains. Every component tag of a template is imported by its
 * file (or is Vue's own, or the file itself).
 */
const ROOT = join(__dirname, '../../src')
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)]))
const vueFiles = [...files(join(ROOT, 'renderer')), ...files(join(ROOT, 'notebook'))].filter((f) => f.endsWith('.vue'))
/** Vue's own components (never imported). */
const BUILT_IN = new Set(['Transition', 'TransitionGroup', 'KeepAlive', 'Teleport', 'Suspense', 'Component', 'RouterView', 'RouterLink'])

/** A file's component tags its script does not bring in. */
function missingIn(file: string): string[] {
  const src = readFileSync(file, 'utf8')
  const scripts = [...src.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n')
  const template = src.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, '')
  const tags = new Set([...template.matchAll(/<([A-Z][A-Za-z0-9]*)[\s/>]/g)].map((m) => m[1]))
  const self = basename(file, '.vue')
  return [...tags].filter((t) => !BUILT_IN.has(t) && t !== self && !new RegExp(`\\b${t}\\b`).test(scripts))
}

describe('the window\'s components', () => {
  it('each component used in a template is imported by its file', () => {
    const offenders = vueFiles.flatMap((f) => missingIn(f).map((t) => `${relative(ROOT, f).split(sep).join('/')}: <${t}>`))
    expect(offenders).toEqual([])
  })
})
