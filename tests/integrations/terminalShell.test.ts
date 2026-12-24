import vm from 'node:vm'
import { describe, expect, it } from 'vitest'
import { commandFailure, commandOutput, commandOver, openMarkTail, parsePromptMark, shellArgs, shellEnv, shellMarks } from '../../src/main/terminal/shellIntegration'
import { fillInserts, insertText, variableValues } from '../../src/main/terminal/presetVariables'

const mark = (fields: string) => `\x1b]633;QV;${fields}\x07`

describe('terminal: the accepted command line mark', () => {
  const accepted = (line?: string) => `\x1b]633;QC${line === undefined ? '' : `;${Buffer.from(line, 'utf8').toString('base64')}`}\x07`
  it('every mark of a chunk in its order: where its output starts and the line typed', () => {
    const text = `echo${accepted('git status')}out${mark('C:\\a||||1|1|0')}PS> ${accepted('npm run build — «сборка»')}rest`
    const marks = shellMarks(text)
    expect(marks.map((m) => (m.kind === 'accepted' ? m.line : m.prompt.cwd))).toEqual(['git status', 'C:\\a', 'npm run build — «сборка»'])
    expect(text.slice(marks[0].end, marks[1].at)).toBe('out')
    expect(text.slice(marks[2].end)).toBe('rest')
  })
  it('an older shell without the line — still the start of the output', () => {
    const text = `x${accepted()}y`
    expect(shellMarks(text)).toEqual([{ kind: 'accepted', at: 1, end: text.length - 1 }])
  })
  it('none — nothing; a mark split between chunks is kept for the next, wherever it is cut', () => {
    expect(shellMarks('plain')).toEqual([])
    const whole = accepted('git')
    for (let i = 1; i < whole.length; i++) expect(openMarkTail(`ab${whole.slice(0, i)}`)).toBe(whole.slice(0, i))
    // another sequence, or a start that never ends — not kept
    expect(openMarkTail('ab\x1b[31mred')).toBe('')
    expect(openMarkTail(`\x1b]633;QC;${'x'.repeat(1_000_001)}`)).toBe('')
  })
  it('a command is over: the prompt back after its line; nothing told — printed and gone quiet', () => {
    const prompt = mark('C:\\a||||1|1|0')
    // a shell still starting: its first prompt is not the command's end
    expect(commandOver(`${prompt}PS> `, false, 0)).toBe(false)
    expect(commandOver(`${prompt}PS> ${accepted('npm i')}added`, false, 60_000)).toBe(false)
    expect(commandOver(`${prompt}PS> ${accepted('npm i')}added${prompt}PS> `, false, 0)).toBe(true)
    expect(commandOver('$ ls\r\na b\r\n$ ', false, 300)).toBe(false)
    expect(commandOver('$ ls\r\na b\r\n$ ', false, 2000)).toBe(true)
    expect(commandOver('$ ls\r\na b\r\n$ ', true, 2000)).toBe(false)
    expect(commandOver('', false, 60_000)).toBe(false)
  })
  it('a command’s own output: no echo of the typing, no suggestions of the history, no next prompt', () => {
    const typed = 'git diff\r\n> git push   [History]\r\n> git commit -m "1"   [History]\r\n'
    const raw = `${typed}${accepted('git diff')}diff --git a/x b/x\r\n+1\r\n${mark('C:\\work||||3|1|0')}home ❯ work ❯ `
    expect(commandOutput(raw)).toBe('diff --git a/x b/x\r\n+1\r\n')
    // still running — up to now
    expect(commandOutput(`${typed}${accepted('npm i')}added 1`)).toBe('added 1')
    // a shell with no marks (a server's) — all it printed
    expect(commandOutput('$ ls\r\na b\r\n$ ')).toBe('$ ls\r\na b\r\n$ ')
  })
})

describe('terminal: the prompt mark', () => {
  it('reads the folder, the tools, the history entry and how the command ended', () => {
    expect(parsePromptMark('C:\\work|C:\\node.exe||C:\\pnpm.cmd|12|0|2')).toEqual({ cwd: 'C:\\work', tools: ['C:\\node.exe', '', 'C:\\pnpm.cmd'], historyId: '12', ok: '0', code: '2' })
  })
  it('tells whether the shell reports its accepted lines', () => {
    expect(parsePromptMark('C:\\work||||12|1|0|1').reports).toBe('1')
    expect(parsePromptMark('C:\\work||||12|1||0')).toMatchObject({ code: '', reports: '0' })
  })
  it('keeps a mark split between chunks for the next one', () => {
    const tail = '\x1b]633;QV;C:\\wo'
    expect(openMarkTail(`output${tail}`)).toBe(tail)
    expect(openMarkTail(`output${mark('C:\\x||||1|1|0')}`)).toBe('')
  })
  it('a failure is its exit code; Ctrl+C (pressed or its code) is none', () => {
    expect(commandFailure(parsePromptMark('C:\\|||||0|2'), false)).toBe(2)
    expect(commandFailure(parsePromptMark('C:\\|||||0|'), false)).toBe(1)
    expect(commandFailure(parsePromptMark('C:\\|||||0|2'), true)).toBeUndefined()
    expect(commandFailure(parsePromptMark('C:\\|||||0|-1073741510'), false)).toBeUndefined()
    expect(commandFailure(parsePromptMark('C:\\|||||1|0'), false)).toBeUndefined()
  })
})

describe('terminal: the shell start', () => {
  it('the profile is skipped only when asked; the wrapper goes encoded', () => {
    expect(shellArgs(true)).not.toContain('-NoProfile')
    expect(shellArgs(false)).toContain('-NoProfile')
    const script = Buffer.from(shellArgs(true).at(-1)!, 'base64').toString('utf16le')
    expect(script).toContain('function global:prompt')
    expect(script).not.toContain('Set-Location')
  })
  it('goes into the folder by its location, last (after the prompt wrapper), quotes doubled', () => {
    const script = Buffer.from(shellArgs(false, "C:\\Проекты\\it's").at(-1)!, 'base64').toString('utf16le')
    expect(script.trimEnd().split('\n').at(-1)).toBe("Set-Location -LiteralPath 'C:\\Проекты\\it''s' -ErrorAction SilentlyContinue")
    expect(script.indexOf('function global:prompt')).toBeLessThan(script.indexOf('Set-Location'))
  })
  it('drops what spoils the colours and marks the terminal', () => {
    const env = shellEnv({ PATH: 'C:\\bin', NO_COLOR: '1', electron_run_as_node: '1', EMPTY: undefined })
    expect(env).toEqual({ PATH: 'C:\\bin', TERM_PROGRAM: 'qvarch', COLORTERM: 'truecolor' })
  })
})

describe('terminal: preset inserts', () => {
  it('a value as it goes into a command', () => {
    expect(insertText('feature/ABC-1'.match(/([A-Z]+-\d+)/))).toBe('ABC-1')
    expect(insertText(['whole'])).toBe('whole')
    expect(insertText(false)).toBe('')
    expect(insertText(null)).toBe('')
    expect(insertText({ a: 1 })).toBe('{"a":1}')
    expect(insertText(3)).toBe('3')
  })
  it('works out {{ js }} and collects the empty ones (not the questions)', () => {
    const ctx = vm.createContext({ task: '', branch: 'main', ask: () => '' })
    const empty: string[] = []
    expect(fillInserts('git commit -m "[{{ task }}] {{ branch.toUpperCase() }} {{ ask(\'Text\') }}"', ctx, empty)).toBe('git commit -m "[] MAIN "')
    expect(empty).toEqual(['task'])
  })
  it('a broken insert names itself', () => {
    expect(() => fillInserts('{{ nope.x }}', vm.createContext({}))).toThrow(/^\{\{nope\.x\}\}: /)
  })
  it('the values of one\'s own variables: a formula sees those above it; a failed one has its error', () => {
    const src = { cwd: process.cwd(), info: { cwd: process.cwd(), branch: 'feature/ABC-42-form' }, shell: 'powershell.exe' }
    const ok = variableValues({ ...src, vars: [{ id: '1', name: 'short', value: "currentBranch.split('/').pop()", js: true }, { id: '2', name: 'title', value: '[{{ short }}]', js: false }] })
    expect(ok.short.value).toBe('ABC-42-form')
    expect(ok.title.value).toBe('[ABC-42-form]')
    expect(ok.task.value).toBe('ABC-42')
    const bad = variableValues({ ...src, vars: [{ id: '1', name: 'a', value: '1', js: true }, { id: '2', name: 'b', value: 'missing.x', js: true }] })
    expect(bad.a.value).toBe('…')
    expect(bad.b.error).toMatch(/missing/)
  })
})
