import { existsSync, readFileSync } from 'node:fs'
import { userInfo } from 'node:os'
import { basename, dirname, join } from 'node:path'
import vm from 'node:vm'
import { BUILTIN_VARS, builtinValues, psQuote, VAR_NAME, type BuiltinVarFacts, type TermInfo, type TermVar } from '../../shared/terminal'
import { fieldInsert } from '../../shared/terminalPresets'
import type { PresetNotes } from './presetNotes'
import { presetScriptFile } from './presetScriptFile'
import { findUp } from './projectInfo'
import { ShellOutputs } from './shellOutputs'

/** A JS insert's time limit (a formula, `{{ … }}`). */
const EVAL_LIMIT_MS = 5000

/** A value as it goes into a command: a regex match → its group (or the whole match); nothing → empty. */
export function insertText(v: unknown): string {
  if (Array.isArray(v)) v = v.length > 1 ? v[v.length - 1] : v[0]
  return v === null || v === undefined || v === false ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
}
/** A text with its `{{ js }}` inserts worked out in a scope (`{{?name}}` — the value given for it, as `ask` has it); `empty` collects the inserts that came out empty (not the questions). */
export function fillInserts(text: string, ctx: vm.Context, empty?: string[]): string {
  return text.replace(/\{\{([\s\S]+?)\}\}/g, (_, expr: string) => {
    try {
      const asked = fieldInsert(expr)
      if (asked) return insertText((ctx.ask as (label: string, def?: string) => unknown)(asked.label, asked.def))
      const v = insertText(vm.runInContext(`(${expr})`, ctx, { timeout: EVAL_LIMIT_MS }))
      if (!v && empty && !/\bask\s*\(/.test(expr)) empty.push(expr.trim())
      return v
    } catch (e) {
      throw new Error(`{{${expr.trim()}}}: ${e instanceof Error ? e.message : String(e)}`)
    }
  })
}

/** Why a JS expression cannot be read ('' — it can); only read, never run. */
export function formulaProblem(expr: string): string {
  try {
    new vm.Script(`(${expr})`)
    return ''
  } catch (e) {
    return `ошибка в выражении ${expr.trim()}: ${e instanceof Error ? e.message : String(e)}`
  }
}
/** Why one of a text's `{{ js }}` inserts cannot be read ('' — all can). */
export const insertsProblem = (text: string): string =>
  [...text.matchAll(/\{\{([\s\S]+?)\}\}/g)].map(([, expr]) => (fieldInsert(expr) ? '' : formulaProblem(expr))).find(Boolean) ?? ''

/** Where the variables are worked out: the shell's folder and line, one's own variables, the shell program for `sh(…)`. */
export interface VariableSource {
  cwd: string
  info?: TermInfo
  vars: TermVar[]
  shell: string
  /** The notebook's notes for `note(…)` (none — it throws). */
  notes?: Pick<PresetNotes, 'note'>
  /** The outputs of `sh(…)` kept between the times the values are shown (none — each time run anew). */
  outputs?: ShellOutputs
}

/** The lock files by package manager, in the order they are looked for. */
const LOCK_FILES = [
  ['pnpm', 'pnpm-lock.yaml'],
  ['yarn', 'yarn.lock'],
  ['npm', 'package-lock.json'],
] as const

/** What the built-in variables are worked out from, for a shell's folder and line (the project read from disk). */
function builtinFacts({ cwd, info }: VariableSource): BuiltinVarFacts {
  let pkg: unknown
  const pkgFile = findUp(cwd, 'package.json')
  try {
    pkg = pkgFile ? JSON.parse(readFileSync(pkgFile, 'utf8')) : undefined
  } catch {
    pkg = undefined
  }
  const root = pkgFile ? dirname(pkgFile) : cwd
  const lockfile = LOCK_FILES.find(([, file]) => existsSync(join(root, file)))?.[0] ?? ''
  return { cwd, dir: basename(cwd), info, now: new Date(), user: userInfo().username, pkg, lockfile, env: process.env }
}

/**
 * The built-in variables for a shell, then one's own (each sees those above it); ask(…) → the answers given. `reuse` —
 * an `sh(…)` output of a moment ago will do (the values only shown; a command to run gets it fresh).
 */
export function variableScope(src: VariableSource, answers: Record<string, string>, reuse = false): vm.Context {
  const { cwd, outputs = new ShellOutputs() } = src
  const ctx = vm.createContext({
    ...builtinValues(builtinFacts(src)),
    ask: (label: string, def = '') => answers[label] ?? def,
    /** A text as one PowerShell argument (in quotes). */
    quote: psQuote,
    /** A notebook note by name or path → its file on disk. */
    note: (ref: string) => {
      if (!src.notes) throw new Error('note(…) здесь недоступна')
      return src.notes.note(ref)
    },
    /** The output of a command in this folder (5 s at most). */
    sh: (command: string) => {
      return outputs.read(String(command), { shell: src.shell, cwd, branch: src.info?.branch }, reuse)
    },
  })
  for (const v of src.vars) {
    if (!VAR_NAME.test(v.name)) continue
    try {
      ctx[v.name] = v.js ? vm.runInContext(`(${v.value || 'undefined'})`, ctx, { timeout: EVAL_LIMIT_MS }) : fillInserts(v.value, ctx)
    } catch (e) {
      throw new Error(`${v.name}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  return ctx
}

/**
 * A preset's command with its `{{ … }}` worked out (JS over the variables; ask(…) → the answers given), and the
 * inserts that came out empty (not the questions — an empty answer is meant). The preset's own script (if it has
 * one) is written to a file — `script` in the command is that file.
 */
export function renderPreset(src: VariableSource, cmd: string, answers: Record<string, string>, script?: string): { text: string; empty: string[] } {
  const empty: string[] = []
  const ctx = variableScope(src, answers)
  if (script?.trim()) ctx.script = presetScriptFile(script)
  const text = fillInserts(cmd, ctx, empty)
  return { text, empty }
}

/** Every variable's value for a shell, as text (or its error) — shown next to the variables. */
export function variableValues(src: VariableSource): Record<string, { value?: string; error?: string }> {
  const out: Record<string, { value?: string; error?: string }> = {}
  const asks: Record<string, string> = new Proxy({}, { get: (_t, k) => `‹${String(k)}›` })
  let ctx: vm.Context
  try {
    ctx = variableScope(src, asks, true)
  } catch (e) {
    // one's own variable failed: the ones before it worked, it has the error
    const msg = e instanceof Error ? e.message : String(e)
    const bad = msg.split(':')[0]
    for (const v of src.vars) {
      if (v.name === bad) {
        out[v.name] = { error: msg.slice(bad.length + 2) }
        break
      }
      out[v.name] = { value: '…' }
    }
    return out
  }
  // the built-in ones first (shown short), then one's own
  for (const b of BUILTIN_VARS) {
    const v = ctx[b.name]
    out[b.name] = { value: b.show?.(v) ?? insertText(v).slice(0, 200) }
  }
  for (const v of src.vars) out[v.name] = VAR_NAME.test(v.name) ? { value: insertText(ctx[v.name]).slice(0, 200) } : { error: 'имя — латиница, цифры, _ и $, не с цифры' }
  return out
}
