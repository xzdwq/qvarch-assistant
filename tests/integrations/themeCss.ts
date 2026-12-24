import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Contrast, ShownScheme } from '../../src/shared/theme'

/** The colours' stylesheets read for the tests: the rules on the root alone, as the browser would pick them. */
const COLORS_DIR = resolve('src/renderer/src/styles/colors')
const FILES = [...readdirSync(COLORS_DIR).map((f) => resolve(COLORS_DIR, f)), resolve('src/renderer/src/lib/base.css')]

interface Rule {
  selectors: string[]
  vars: Record<string, string>
}
const RULES: Rule[] = FILES.flatMap((file) => {
  const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selectors: m[1].split(',').map((s) => s.trim()),
    vars: Object.fromEntries([...m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((v) => [v[1], v[2].trim()])),
  }))
}).filter((r) => r.selectors.every((s) => /^:root(\[[^\]]+\])*$/.test(s)))

/** The variables the rules set for the light scheme alone, by any contrast. */
export const LIGHT_VARS = new Set(RULES.filter((r) => r.selectors.some((s) => s.includes("[data-scheme='light']"))).flatMap((r) => Object.keys(r.vars)))
/** The variables of the dark look (the rules of no scheme): each with a value of it. */
export const DARK_VARS: Record<string, string> = Object.assign({}, ...RULES.filter((r) => r.selectors.every((s) => !s.includes('data-scheme'))).map((r) => r.vars))

/** The root's variables under a scheme and a contrast (more attributes in the selector — stronger; equal — the later one). */
export function colorVars(scheme: ShownScheme, contrast: Contrast): Record<string, string> {
  const on = [`[data-scheme='${scheme}']`, `[data-contrast='${contrast}']`]
  const strength = (r: Rule) => Math.max(-1, ...r.selectors.map((s) => s.match(/\[[^\]]+\]/g) ?? []).map((attrs) => (attrs.every((a) => on.includes(a)) ? attrs.length : -1)))
  const taken = RULES.map((r) => ({ r, n: strength(r) })).filter((x) => x.n >= 0)
  return Object.assign({}, ...taken.sort((a, b) => a.n - b.n).map((x) => x.r.vars))
}

/** A variable's value with the variables in it put in. */
export function resolved(vars: Record<string, string>, name: string): string {
  return (vars[name] ?? '').replace(/var\((--[\w-]+)\)/g, (_m, n: string) => resolved(vars, n))
}
